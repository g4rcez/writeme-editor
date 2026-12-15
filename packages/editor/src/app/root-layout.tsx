import { useNotification } from "@g4rcez/components";
import { CornersOutIcon } from "@phosphor-icons/react/dist/csr/CornersOut";
import { Fragment, Suspense, useEffect, useRef } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Alert } from "@/app/components/alert";
import { Confirm } from "@/app/components/confirm";
import { Prompt } from "@/app/components/prompt";
import { useLayoutStore } from "@/app/contexts/layout-context";
import { usePhoneShell } from "@/app/hooks/use-is-compact";
import { useMobileNavigation } from "@/app/hooks/use-mobile-navigation";
import { usePwaUpdate } from "@/app/hooks/use-pwa-update";
import { useCommandKeys } from "@/app/keyboard/use-command-keys";
import { useRecordNoteOpens } from "@/app/picker/use-record-note-opens";
import { useSequenceKeys } from "@/app/keyboard/use-sequence-keys";
import { LayoutDialogs } from "@/app/layouts/layout-dialogs";
import { MainLayout } from "@/app/layouts/main.layout";
import { PhoneLayout } from "@/app/layouts/phone.layout";
import { migrateWebOnlyNotesToDirectory } from "@/app/lib/open-directory-as-workspace";
import { notificationRef } from "@/app/notification-ref";
import { ReminderDialog } from "@/app/components/reminder-dialog";
import { useReminders } from "@/app/hooks/use-reminders";
import { classifyFile } from "@/lib/file-kind";
import { isElectron } from "@/lib/is-electron";
import { clearSuppressedNoteRouteTabOpens } from "@/lib/note-route-tab-open-suppression";
import { getRouteForTab, isAiChatTab, isTerminalTab } from "@/lib/tab-target";
import { isFloatingEditorWindow } from "@/lib/window-mode";
import { globalState, hasPendingTabPersistence, useGlobalStore } from "@/store/global.store";
import { isNoteStub, Note, NoteType, toNoteStub } from "@/store/note";
import { repositories } from "@/store/repositories";
import { useUIStore } from "@/store/ui.store";
import { canonicalImportPath } from "@/lib/obsidian-import";
import { isWorkspaceDocumentFile } from "@/types/workspace-files";


const waitMap = new Map<string, string>();

export const RootLayout = () => {
    const phoneShell = usePhoneShell();
    const [state, dispatch] = useGlobalStore((state) => ({
        tabs: state.tabs,
        activeTabId: state.activeTabId,
        directory: state.directory,
        terminalSessions: state.terminalSessions,
        note: state.note,
    }));
    const [uiState, uiDispatch] = useUIStore((state) => ({
        alert: state.alert,
        confirm: state.confirm,
        prompt: state.prompt,
        focusMode: state.focusMode,
    }));
    const layoutDispatch = useLayoutStore.dispatchers;
    notificationRef.current = useNotification();
    useReminders();
    usePwaUpdate();
    useMobileNavigation();
    const navigate = useNavigate();
    const location = useLocation();
    const prevTabsRef = useRef(state.tabs);
    const restoreTabOnStartup = useRef(location.pathname === "/");
    const isFloatingPanel =
        isFloatingEditorWindow ||
        window.location.hash.includes("quicknote") ||
        window.location.hash.includes("mathnote");

    useEffect(() => {
        clearSuppressedNoteRouteTabOpens();
    }, [location.pathname, location.search]);

    useEffect(() => {
        const protectPendingTabs = (event: BeforeUnloadEvent): void => {
            if (hasPendingTabPersistence()) {event.preventDefault();}
        };
        window.addEventListener("beforeunload", protectPendingTabs);
        return () => window.removeEventListener("beforeunload", protectPendingTabs);
    }, []);

    useEffect(() => {
        if (!isElectron()) {return;}
        return window.electronAPI.onOpenFile(async ({ filePath, wait, requestId }) => {
            try {
                // `--wait` is the external-editor contract ($EDITOR): the file must open as an editable note
                // whatever its extension, so only plain opens are routed by file type.
                const fileKind = wait ? ({ kind: "text" } as const) : classifyFile(filePath);
                const basename = filePath.split(/[\\/]/).pop() ?? filePath;
                if (fileKind.kind === "media") {
                    const result = await window.electronAPI.fs.readBinaryFile(filePath);
                    if (!result?.success || !result.data) {
                        throw new Error(result?.error ?? "Failed to read file");
                    }
                    const blob = new Blob([result.data as BlobPart], { type: fileKind.mimeType });
                    uiDispatch.openMediaPreview([
                        { src: URL.createObjectURL(blob), type: fileKind.mediaType, title: basename },
                    ]);
                    return;
                }
                const existing = await window.electronAPI.db.notes.getByFilePath(filePath);
                let noteId: string;
                if (existing) {
                    noteId = existing.id;
                } else {
                    const result = await window.electronAPI.fs.readFile(filePath);
                    if (!result?.success || typeof result.content !== "string") {
                        throw new Error(result?.error ?? "Failed to read file");
                    }
                    const title = basename.replace(/\.[^.]+$/, "");
                    const noteType = fileKind.kind === "json" ? NoteType.json : undefined;
                    const note = Note.new(title, result.content, noteType);
                    note.setFilePath(filePath, result.lastModified ? new Date(result.lastModified) : new Date());
                    note.fileSize = typeof result.fileSize === "number" ? result.fileSize : result.content.length;
                    await repositories.notes.save(note);
                    noteId = note.id;
                }
                if (wait) {
                    waitMap.set(noteId, requestId);
                }
                await dispatch.selectNoteById(noteId);
                navigate(`/note/${noteId}`);
            } catch (error) {
                console.error("Failed to open file from CLI:", error);
            }
        });
    }, []);

    useEffect(() => {
        if (!isElectron()) {return;}
        return window.electronAPI.onOpenFolder(({ folderPath }) => {
            if (state.directory === folderPath) {return;}
            void (async () => {
                try {
                    await migrateWebOnlyNotesToDirectory(folderPath);
                    await dispatch.switchWorkspace(folderPath);
                } catch (error) {
                    console.error("Failed to open folder from CLI:", error);
                }
            })();
        });
    }, [dispatch, state.directory]);

    useEffect(() => {
        if (!isElectron()) {return;}
        return window.electronAPI.onNavigate((pathname) => {
            navigate(pathname);
        });
    }, [navigate]);

    useEffect(() => {
        if (!isElectron()) {return;}
        void window.electronAPI.app.rendererReady(state.directory);
    }, [state.directory]);

    useEffect(() => {
        if (!isElectron() || !state.directory) {return;}

        // Only what changed is reloaded. A changed file refreshes that one note; added or removed files load just the
        // files that appeared. Re-reading the whole workspace on every event cost one IPC read per note.
        const fileTimers = new Map<string, ReturnType<typeof setTimeout>>();
        let directoryTimer: ReturnType<typeof setTimeout> | null = null;
        const refreshDirectory = () => {
            if (directoryTimer) {clearTimeout(directoryTimer);}
            directoryTimer = setTimeout(() => {
                directoryTimer = null;
                const sync = repositories.notes.syncWorkspaceDelta?.bind(repositories.notes);
                const load = sync
                    ? sync(globalState().notes)
                    : repositories.notes.list();
                void load
                    .then((notes) => {
                        if (notes) {dispatch.notes(notes);}
                    })
                    .catch((error) => console.error("Failed to refresh workspace notes:", error));
            }, 400);
        };
        const refreshFile = (filePath: string) => {
            const pending = fileTimers.get(filePath);
            if (pending) {clearTimeout(pending);}
            fileTimers.set(
                filePath,
                setTimeout(() => {
                    fileTimers.delete(filePath);
                    const key = canonicalImportPath(filePath);
                    const known = globalState().notes.find(
                        (note) => note.filePath && canonicalImportPath(note.filePath) === key,
                    );
                    if (!known) {return refreshDirectory();}
                    void repositories.notes
                        .getOne(known.id)
                        .then((fresh) => {
                            if (!fresh) {return refreshDirectory();}
                            // list only: the open note is not replaced underneath an editor that may hold edits
                            // a title-only entry stays title-only
                            const entry = isNoteStub(known) ? toNoteStub(fresh) : fresh;
                            dispatch.notes(globalState().notes.map((note) => (note.id === entry.id ? entry : note)));
                        })
                        .catch((error) => console.error("Failed to refresh changed note:", error));
                }, 150),
            );
        };
        const unsubscribeFileChanges = window.electronAPI.fs.onFileChanged(({ filePath }) => {
            if (isWorkspaceDocumentFile(filePath)) {refreshFile(filePath);}
        });
        const unsubscribeDirectoryChanges = window.electronAPI.fs.onDirChanged(refreshDirectory);

        return () => {
            unsubscribeFileChanges();
            unsubscribeDirectoryChanges();
            if (directoryTimer) {clearTimeout(directoryTimer);}
            for (const timer of fileTimers.values()) {clearTimeout(timer);}
        };
    }, [dispatch, state.directory]);

    useEffect(() => {
        if (!isElectron()) {return;}
        const prevTabs = prevTabsRef.current;
        const removedTabs = prevTabs.filter((pt) => !state.tabs.some((ct) => ct.id === pt.id));
        for (const tab of removedTabs) {
            if (isAiChatTab(tab) || isTerminalTab(tab)) {continue;}
            const requestId = waitMap.get(tab.noteId);
            if (requestId) {
                void window.electronAPI.app.notifyFileClosed(requestId).catch((error: unknown) => {
                    console.error("Failed to notify CLI that its file was closed:", error);
                });
                waitMap.delete(tab.noteId);
            }
        }
        prevTabsRef.current = state.tabs;
    }, [state.tabs]);

    useEffect(() => {
        if (location.pathname !== "/") {
            restoreTabOnStartup.current = false;
            return;
        }
        if (!restoreTabOnStartup.current || state.activeTabId === null) {return;}
        const activeTab = state.tabs.find(
            (tab) =>
                tab.id === state.activeTabId ||
                (!isAiChatTab(tab) && !isTerminalTab(tab) && tab.noteId === state.activeTabId),
        );
        if (activeTab) {
            restoreTabOnStartup.current = false;
            navigate(getRouteForTab(activeTab), { replace: true });
        }
    }, [location.pathname, navigate, state.activeTabId, state.tabs]);

    useEffect(() => {
        if (!location.pathname.startsWith("/settings")) {return;}

        layoutDispatch.setActivity("settings");
        if (window.matchMedia("(min-width: 768px)").matches) {
            uiDispatch.setSidebarOpen(true);
        }
    }, [location.pathname]);

    useEffect(() => {
        if (!state.note || !location.pathname.startsWith("/note/")) {return;}
        const handleKeyDown = (event: KeyboardEvent): void => {
            if (event.key !== "Enter" && event.key !== " ") {return;}
        };
        document.addEventListener("keydown", handleKeyDown, { capture: true });
        return () => {
            document.removeEventListener("keydown", handleKeyDown, { capture: true });
        };
    }, [location.pathname, state.note?.id]);

    useCommandKeys();
    useRecordNoteOpens();
    useSequenceKeys();

    useEffect(() => {
        if (!isFloatingPanel) {return;}
        document.documentElement.style.background = "transparent";
        document.body.style.background = "transparent";
    }, [isFloatingPanel]);

    if (isFloatingPanel) {
        return (
            <div className="relative flex h-screen flex-col overflow-hidden rounded-none bg-background p-3 text-foreground ring-1 ring-border/40">
                <div className="quicknote-window-drag-strip" />
                {isFloatingEditorWindow && (
                    <Fragment>
                        <LayoutDialogs />
                        {uiState.alert && (
                            <Alert
                                open={uiState.alert.open}
                                title={uiState.alert.title}
                                message={uiState.alert.message}
                                type={uiState.alert.type}
                                onClose={() => uiDispatch.clearAlert()}
                            />
                        )}
                        {uiState.confirm && (
                            <Confirm
                                open={uiState.confirm.open}
                                title={uiState.confirm.title}
                                message={uiState.confirm.message}
                                type={uiState.confirm.type}
                                confirmText={uiState.confirm.confirmText}
                                cancelText={uiState.confirm.cancelText}
                                onConfirm={uiState.confirm.onConfirm}
                                onCancel={() => {
                                    uiState.confirm?.onCancel?.();
                                    uiDispatch.clearConfirm();
                                }}
                            />
                        )}
                        {uiState.prompt && (
                            <Prompt
                                open={uiState.prompt.open}
                                title={uiState.prompt.title}
                                message={uiState.prompt.message}
                                initialValue={uiState.prompt.initialValue}
                                placeholder={uiState.prompt.placeholder}
                                onConfirm={(val) => {
                                    uiState.prompt?.onConfirm(val);
                                    uiDispatch.clearPrompt();
                                }}
                                onCancel={() => {
                                    uiState.prompt?.onCancel?.();
                                    uiDispatch.clearPrompt();
                                }}
                            />
                        )}
                    </Fragment>
                )}
                <Suspense fallback={null}>
                    <div className="flex h-full min-h-0 flex-1 flex-col">
                        <Outlet />
                        <ReminderDialog />
                    </div>
                </Suspense>
            </div>
        );
    }

    return (
        <div className="isolate flex h-screen flex-1 flex-col items-center justify-center overflow-hidden print:block print:h-auto print:overflow-visible">
            <LayoutDialogs />
            <ReminderDialog />
            {/* no Suspense boundary here: anything that suspended later would hide the open editor, which then crashes */}
            {phoneShell ? <PhoneLayout /> : <MainLayout />}
            {uiState.focusMode && (
                <button
                    type="button"
                    title="Exit focus mode (⌘⇧F)"
                    onClick={() => uiDispatch.toggleFocusMode()}
                    className="animate-fade-in fixed right-6 bottom-6 z-50 flex items-center gap-2 rounded-none border border-border bg-background px-4 py-2 text-sm text-foreground/70 shadow-medium transition-[transform,color,background-color,border-color] hover:scale-105 hover:text-foreground"
                >
                    <CornersOutIcon className="size-4" />
                    <span>Exit Focus</span>
                </button>
            )}
            {uiState.alert && (
                <Alert
                    open={uiState.alert.open}
                    title={uiState.alert.title}
                    message={uiState.alert.message}
                    type={uiState.alert.type}
                    onClose={() => uiDispatch.clearAlert()}
                />
            )}
            {uiState.confirm && (
                <Confirm
                    open={uiState.confirm.open}
                    title={uiState.confirm.title}
                    message={uiState.confirm.message}
                    type={uiState.confirm.type}
                    confirmText={uiState.confirm.confirmText}
                    cancelText={uiState.confirm.cancelText}
                    onConfirm={uiState.confirm.onConfirm}
                    onCancel={() => {
                        uiState.confirm?.onCancel?.();
                        uiDispatch.clearConfirm();
                    }}
                />
            )}
            {uiState.prompt && (
                <Prompt
                    open={uiState.prompt.open}
                    title={uiState.prompt.title}
                    message={uiState.prompt.message}
                    initialValue={uiState.prompt.initialValue}
                    placeholder={uiState.prompt.placeholder}
                    onConfirm={(val) => {
                        uiState.prompt?.onConfirm(val);
                        uiDispatch.clearPrompt();
                    }}
                    onCancel={() => {
                        uiState.prompt?.onCancel?.();
                        uiDispatch.clearPrompt();
                    }}
                />
            )}
        </div>
    );
};
