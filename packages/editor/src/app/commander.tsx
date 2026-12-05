import { type CommandItemTypes, CommandPalette, uuid } from "@g4rcez/components";
import { ChatCircleDotsIcon, NoteIcon, TerminalIcon } from "@phosphor-icons/react";
import { GithubLogoIcon } from "@phosphor-icons/react/dist/csr/GithubLogo";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import type { NoteGroup } from "@/store/repositories/entities/note-group";
import type { Tab } from "@/store/repositories/entities/tab";
import type { TerminalSession } from "@/store/repositories/entities/terminal-session";
import { version } from "@/../../../package.json";
import { useLayoutStore } from "@/app/contexts/layout-context";
import { addFrontmatterToCurrentEditor } from "@/app/frontmatter";
import { saveNoteTitle } from "@/app/note-title";
import { useTemplates } from "@/app/hooks/use-templates";
import { notificationRef } from "@/app/notification-ref";
import { getExistingDailyQuickNote } from "@/lib/daily-quick-note";
import { getEditorMarkdown } from "@/lib/editor-storage";
import { utf8ToBase64 } from "@/lib/encoding";
import { isElectron } from "@/lib/is-electron";
import { availableCommands } from "@/lib/mobile-commands";
import { suppressNoteRouteTabOpen } from "@/lib/note-route-tab-open-suppression";
import { printDocument } from "@/lib/print-document";
import { getRouteForTab, isAiChatTab, isTerminalTab } from "@/lib/tab-target";
import { isFloatingEditorWindow } from "@/lib/window-mode";
import { CommanderType, globalState, type CommanderState, type GlobalDispatchers } from "@/store/global.store";
import { isNoteStub, Note } from "@/store/note";
import { repositories } from "@/store/repositories";
import { SettingsService } from "@/store/settings";
import { uiDispatch } from "@/store/ui.store";
import { editorGlobalRef } from "./editor-global-ref";
import { mapShortcutOS, Type, useWritemeShortcuts } from "./elements/shortcut-items";
import { useAiChatTabs } from "./hooks/use-ai-chat-tabs";
import { useNoteTabs } from "./hooks/use-note-tabs";

const GithubProjectLink = () => (
    <a
        target="_blank"
        rel="noopener noreferrer"
        className="link flex items-center gap-1"
        href="https://github.com/g4rcez/writeme-editor"
    >
        <GithubLogoIcon />
        writeme
    </a>
);

type Props = {
    note: Note | null;
    tabs: Array<Tab>;
    notes: Array<Note>;
    noteGroups: Array<NoteGroup>;
    terminalSessions: Array<TerminalSession>;
    commander: CommanderState;
    dispatch: GlobalDispatchers;
};

export const Commander = (props: Props) => {
    const dispatch = props.dispatch;
    const [, layoutDispatch] = useLayoutStore();
    const { templates } = useTemplates();
    const commands = useWritemeShortcuts();
    const navigate = useNavigate();

    const showActivity = (activity: Parameters<typeof layoutDispatch.setActivity>[0]) => {
        if (isFloatingEditorWindow && activity === "templates") {
            navigate("/settings/templates");
            return;
        }
        layoutDispatch.setActivity(activity);
        uiDispatch.setSidebarOpen(true);
    };

    const openNoteVersion = useRef(0);
    useEffect(() => () => { openNoteVersion.current += 1; }, []);
    const openNote = useCallback(
        async (noteId: string): Promise<void> => {
            const version = ++openNoteVersion.current;
            if (!isFloatingEditorWindow) {
                navigate(`/note/${noteId}`);
                return;
            }
            const state = globalState();
            const listed = state.note?.id === noteId ? state.note : state.notes.find((note) => note.id === noteId);
            const cached = isNoteStub(listed) ? undefined : listed;
            try {
                const loaded = cached ?? await repositories.notes.getOne(noteId);
                const current = globalState();
                if (version !== openNoteVersion.current || current.directory !== state.directory) {return;}
                const found = current.note?.id === noteId ? current.note : current.notes.find((note) => note.id === noteId);
                const note = found && !isNoteStub(found) ? found : loaded;
                if (!note || note.deletedAt) {
                    uiDispatch.setError("This note is no longer available.");
                    return;
                }
                dispatch.syncNoteFromRepository(note);
                dispatch.setNote(note);
                navigate("/floating-editor");
            } catch {
                if (version === openNoteVersion.current && globalState().directory === state.directory) {
                    uiDispatch.setError("Could not open this note. Try again.");
                }
            }
        },
        [dispatch, navigate],
    );

    const notesSig = useMemo(() => props.notes.map((n: Note) => `${n.id}:${n.title}`).join("|"), [props.notes]);

    const noteGroup = useMemo(
        (): Array<CommandItemTypes> => [
            {
                type: "shortcut",
                title: "Open today's note",
                action: async (args) => {
                    args.setOpen(false);
                    try {
                        const existing = await getExistingDailyQuickNote(new Date());
                        if (existing) {
                            await openNote(existing.id);
                        } else {
                            dispatch.setCreateNoteDialog({ isOpen: true, type: "quick" });
                        }
                    } catch (error) {
                        uiDispatch.setError(error instanceof Error ? error.message : "Failed to open today's note.");
                    }
                },
            },
            ...(!isFloatingEditorWindow
                ? [
                      {
                          type: "shortcut" as const,
                          title: "Search note content",
                          action: (args: { setOpen: (value: boolean) => void }) => {
                              args.setOpen(false);
                              layoutDispatch.setActivity("search");
                              uiDispatch.setSidebarOpen(true);
                          },
                      },
                  ]
                : []),
            ...globalState().notes.map(({ id, title }: Note): CommandItemTypes => ({
                Icon: (
                    <span className="flex items-center gap-1 text-xs text-primary">
                        <NoteIcon />
                        Note
                    </span>
                ),
                type: "shortcut",
                title,
                action: (args) => {
                    args.setOpen(false);
                    void openNote(id);
                },
            })),
        ],
        [notesSig, openNote, layoutDispatch, dispatch],
    );

    const notesById = useNoteTabs(props.notes);
    const chatsById = useAiChatTabs(globalState().directory, props.tabs);
    const terminalSessionsById = useMemo(
        () => new Map(props.terminalSessions.map((session) => [session.id, session])),
        [props.terminalSessions],
    );

    const openedTabsGroup = useMemo(
        (): Array<CommandItemTypes> =>
            [...props.tabs]
                .sort((a, b) => a.order - b.order)
                .map((tab): CommandItemTypes => {
                    const isChatTab = isAiChatTab(tab);
                    const isTerminal = isTerminalTab(tab);
                    const note = isChatTab || isTerminal ? undefined : notesById.get(tab.noteId);
                    const chat = isChatTab ? chatsById.get(tab.noteId) : undefined;
                    const terminalSession = isTerminal ? terminalSessionsById.get(tab.noteId) : undefined;
                    let title = note?.title || "Untitled";
                    let typeLabel = "Tab";
                    let Icon: CommandItemTypes["Icon"];

                    if (isTerminal) {
                        title = terminalSession?.title?.trim() || "Terminal";
                        typeLabel = "Terminal";
                        Icon = (
                            <span className="flex items-center gap-1 text-xs text-primary">
                                <TerminalIcon />
                                Terminal
                            </span>
                        );
                    } else if (isChatTab) {
                        title = chat?.title?.trim() || "AI Chat";
                        typeLabel = "Chat";
                        Icon = (
                            <span className="flex items-center gap-1 text-xs text-primary">
                                <ChatCircleDotsIcon />
                                Chat
                            </span>
                        );
                    }

                    return {
                        Icon,
                        type: "shortcut",
                        title: `${typeLabel}: ${title}`,
                        action: async (args) => {
                            args.setOpen(false);
                            if (isTerminal || isChatTab) {openNoteVersion.current += 1;}
                            if (isTerminal) {
                                await dispatch.addTerminalTab(tab.noteId);
                            } else if (isChatTab) {
                                await dispatch.addAiChatTab(tab.noteId);
                            } else {
                                await openNote(tab.noteId);
                                return;
                            }
                            navigate(getRouteForTab(tab));
                        },
                    };
                }),
        [props.tabs, notesById, chatsById, terminalSessionsById, dispatch, navigate, openNote],
    );

    const createNewTerminal = useCallback(async (): Promise<void> => {
        const sessionId = uuid();
        await dispatch.addTerminalTab(sessionId);
        navigate(`/terminal/${encodeURIComponent(sessionId)}`);
    }, [dispatch, navigate]);

    const getTerminalTabTitle = useCallback(
        (tab: Tab): string => terminalSessionsById.get(tab.noteId)?.title?.trim() || "Terminal",
        [terminalSessionsById],
    );

    const closeTabsSequentially = useCallback(
        (tabsToClose: Array<Tab>): void => {
            for (const tab of tabsToClose) {
                if (!isAiChatTab(tab) && !isTerminalTab(tab)) {
                    suppressNoteRouteTabOpen(tab.noteId);
                }
            }

            const closeAt = (index: number): void => {
                const tab = tabsToClose[index];
                if (!tab) {
                    dispatch.setNote(null);
                    navigate("/", { replace: true });
                    return;
                }

                const closeAndContinue = async (): Promise<void> => {
                    await dispatch.removeTab(tab.id);
                    closeAt(index + 1);
                };

                if (!isTerminalTab(tab)) {
                    void closeAndContinue();
                    return;
                }

                const title = getTerminalTabTitle(tab);
                uiDispatch.setConfirm({
                    open: true,
                    type: "danger",
                    title: `Close ${title}?`,
                    message: `Closing terminal "${title}" will kill its running shell session.`,
                    confirmText: "Close Terminal",
                    onConfirm: () => {
                        uiDispatch.clearConfirm();
                        void closeAndContinue();
                    },
                    onCancel: () => uiDispatch.clearConfirm(),
                });
            };

            closeAt(0);
        },
        [dispatch, getTerminalTabTitle, navigate],
    );

    const options = useMemo(() => {
        if (props.commander.type === CommanderType.Notes) {
            return noteGroup;
        }

        if (props.commander.type === CommanderType.OpenTabs) {
            return openedTabsGroup;
        }

        const currentNote = props.note;
        const notesItem: CommandItemTypes = {
            title: "Notes",
            type: "group",
            items: [
                {
                    title: "New note",
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        setTimeout(() => {
                            dispatch.setCreateNoteDialog({ isOpen: true, type: "note" });
                        }, 50);
                    },
                },
                {
                    title: "New meeting note",
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        setTimeout(() => {
                            dispatch.setCreateNoteDialog({ isOpen: true, type: "meeting-note" });
                        }, 50);
                    },
                },
                {
                    title: "New task board",
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        dispatch.setCreateNoteDialog({ isOpen: true, type: "task" });
                    },
                },
                {
                    title: "New handwritten note",
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        setTimeout(() => {
                            dispatch.setCreateNoteDialog({ isOpen: true, type: "freehand" });
                        }, 50);
                    },
                },
                {
                    title: "Import PDF",
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        dispatch.setCreateNoteDialog({ isOpen: true, type: "pdf" });
                    },
                },
                {
                    title: "New excalidraw",
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        setTimeout(() => {
                            dispatch.setCreateNoteDialog({
                                isOpen: true,
                                type: "excalidraw",
                            });
                        }, 50);
                    },
                },
                {
                    title: "Quick note",
                    shortcut: mapShortcutOS("mod+alt+n"),
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        if (isElectron()) {
                            window.electronAPI.app.openQuickNote();
                        } else {
                            setTimeout(() => {
                                dispatch.setCreateNoteDialog({ isOpen: true, type: "quick" });
                            }, 50);
                        }
                    },
                },
                ...(isElectron()
                    ? [
                          {
                              title: "Floating editor",
                              shortcut: mapShortcutOS("mod+alt+p"),
                              type: "shortcut" as const,
                              action: (args: { setOpen: (value: boolean) => void }) => {
                                  args.setOpen(false);
                                  void window.electronAPI.app.openFloatingEditor();
                              },
                          },
                      ]
                    : []),
                {
                    title: 'New "read it later" note',
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        setTimeout(() => {
                            dispatch.readItLaterDialog(true);
                        }, 50);
                    },
                },
                ...(props.note
                    ? [
                          {
                              title: "Add frontmatter",
                              type: "shortcut" as const,
                              action: (args: { setOpen: (v: boolean) => void }) => {
                                  args.setOpen(false);
                                  addFrontmatterToCurrentEditor();
                              },
                          },
                      ]
                    : []),
                ...(currentNote
                    ? [
                          {
                              title: "Rename current note",
                              type: "shortcut" as const,
                              action: (args: { setOpen: (value: boolean) => void }) => {
                                  args.setOpen(false);
                                  uiDispatch.setPrompt({
                                      open: true,
                                      title: "Rename note",
                                      initialValue: currentNote.title,
                                      placeholder: "Note title",
                                      onConfirm: (title) => {
                                          void saveNoteTitle(currentNote, title, dispatch);
                                      },
                                  });
                              },
                          },
                      ]
                    : []),
                {
                    title: "Import GitHub Gist",
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        navigate("/gist");
                    },
                },
                ...(props.note && !props.note.favorite
                    ? [
                          {
                              title: "Add current note as favorite",
                              type: "shortcut" as const,
                              action: async (args: { setOpen: (v: boolean) => void }) => {
                                  args.setOpen(false);
                                  const updatedNote = Note.parse({
                                      ...props.note,
                                      favorite: true,
                                  });
                                  try {
                                      await repositories.notes.update(updatedNote.id, updatedNote);
                                      const notes = props.notes.some((n) => n.id === updatedNote.id)
                                          ? props.notes.map((n) => (n.id === updatedNote.id ? updatedNote : n))
                                          : props.notes.concat(updatedNote);
                                      dispatch.setNote(updatedNote);
                                      dispatch.notes(notes);
                                      notificationRef.current?.(<span>Added {updatedNote.title} to favorites</span>, {
                                          theme: "success",
                                          closable: true,
                                          timeout: 3000,
                                      });
                                  } catch (error) {
                                      uiDispatch.setError(
                                          error instanceof Error ? error.message : "Failed to add note to favorites",
                                      );
                                  }
                              },
                          },
                      ]
                    : []),
                {
                    title: "Share content",
                    type: "shortcut",
                    action: (args) => {
                        const editor = editorGlobalRef.current;
                        const content = editor ? getEditorMarkdown(editor) : (props.note?.content ?? "");
                        const encoded = utf8ToBase64(content);
                        const url = isElectron()
                            ? `${window.location.origin}/#/share?q=${encoded}`
                            : `${window.location.origin}/share?q=${encoded}`;
                        navigator.clipboard.writeText(url);
                        args.setOpen(false);
                    },
                },
                ...(props.note
                    ? [
                          {
                              title: "Print/Export current note",
                              type: "shortcut" as const,
                              action: (args: { setOpen: (v: boolean) => void }) => {
                                  args.setOpen(false);
                                  window.requestAnimationFrame(() => {
                                      printDocument({ title: props.note?.title });
                                  });
                              },
                          },
                      ]
                    : []),
                {
                    title: "Inspect Json",
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        setTimeout(() => {
                            dispatch.setInspectJsonDialog(true);
                        }, 50);
                    },
                },
                ...(editorGlobalRef.current
                    ? [
                          {
                              title: "View Tasks",
                              type: "shortcut" as const,
                              action: (args: { setOpen: (v: boolean) => void }) => {
                                  uiDispatch.openTasksDialog();
                                  args.setOpen(false);
                              },
                          },
                      ]
                    : []),
                ...noteGroup,
            ],
        };
        const actions = commands
            .filter((x) => !x.hidden)
            .filter((x) => x.type === Type.Shortcut)
            .map((x): CommandItemTypes => ({
                title: x.description,
                shortcut: mapShortcutOS(x.bind),
                type: "shortcut",
                action: (args) => {
                    args.setOpen(false);
                    x.action();
                },
            }));
        const otherStuff: Array<CommandItemTypes> = [
            {
                title: "Actions",
                type: "group",
                items: [
                    {
                        type: "shortcut",
                        title: "All notes",
                        action: () => navigate("/notes"),
                    },
                    {
                        type: "shortcut",
                        title: "Close all tabs",
                        action: (args) => {
                            args.setOpen(false);
                            closeTabsSequentially([...props.tabs].sort((a, b) => a.order - b.order));
                        },
                    },
                    {
                        type: "shortcut",
                        title: "Open note",
                        action: (args) => {
                            dispatch.commander(true, CommanderType.Notes);
                            args.setOpen(false);
                        },
                    },
                    {
                        type: "shortcut",
                        title: "New Terminal",
                        action: (args) => {
                            args.setOpen(false);
                            void createNewTerminal();
                        },
                    },
                    {
                        type: "shortcut",
                        title: "AI Assistant",
                        action: (args) => {
                            dispatch.setAiDrawer({ isOpen: true, chatId: null });
                            args.setOpen(false);
                        },
                    },
                    ...(props.note
                        ? [
                              {
                                  type: "shortcut" as const,
                                  title: "Open chat",
                                  action: (args: { setOpen: (v: boolean) => void }) => {
                                      dispatch.setAiDrawer({ isOpen: true, chatId: null });
                                      args.setOpen(false);
                                  },
                              },
                          ]
                        : []),
                    ...actions,
                ],
            },
            {
                title: "Navigate",
                type: "group",
                items: [
                    {
                        type: "shortcut",
                        title: "Templates",
                        action: (args) => {
                            args.setOpen(false);
                            showActivity("templates");
                        },
                    },
                    {
                        type: "shortcut",
                        title: "Calendar",
                        action: (args) => {
                            args.setOpen(false);
                            navigate("/calendar");
                        },
                    },
                    {
                        type: "shortcut",
                        title: "Views",
                        action: (args) => {
                            args.setOpen(false);
                            navigate("/views");
                        },
                    },
                    ...(isElectron()
                        ? [
                              {
                                  type: "shortcut" as const,
                                  title: "Folder workspace",
                                  action: (args: { setOpen: (v: boolean) => void }) => {
                                      args.setOpen(false);
                                      navigate("/folder");
                                  },
                              },
                          ]
                        : []),
                    {
                        type: "shortcut",
                        title: "Migrate data",
                        action: (args) => {
                            args.setOpen(false);
                            navigate("/migrate");
                        },
                    },
                ],
            },
            {
                title: "About",
                type: "group",
                items: [
                    {
                        title: "About the project",
                        type: "shortcut",
                        action: (args) => {
                            args.setOpen(false);
                            navigate("/about");
                        },
                    },
                    {
                        title: "Examples",
                        type: "shortcut",
                        action: (args) => {
                            args.setOpen(false);
                            navigate("/examples");
                        },
                    },
                    {
                        title: "Shortcut/Help menu",
                        type: "shortcut",
                        action: (args) => {
                            args.setOpen(false);
                            dispatch.help(true);
                        },
                    },
                    {
                        title: "Settings",
                        type: "shortcut",
                        action: (args) => {
                            args.setOpen(false);
                            navigate("/settings");
                        },
                    },
                ],
            },
        ];
        const templateItem: CommandItemTypes = {
            title: "Templates",
            type: "group",
            items: [
                {
                    title: "Manage templates",
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        showActivity("templates");
                    },
                },
                ...templates.map((t): CommandItemTypes => ({
                    title: `Template: ${t.title}`,
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        setTimeout(() => {
                            dispatch.setCreateNoteDialog({
                                isOpen: true,
                                type: "note",
                                templateId: t.id,
                            });
                        }, 50);
                    },
                })),
            ],
        };

        const noteGroupsItem: CommandItemTypes = {
            title: "Note Groups",
            type: "group",
            items: [
                ...(props.note
                    ? [
                          {
                              title: "Add current note to group",
                              type: "shortcut" as const,
                              action: (args: { setOpen: (v: boolean) => void }) => {
                                  args.setOpen(false);
                                  setTimeout(() => dispatch.setAddToGroupDialog(true), 50);
                              },
                          },
                      ]
                    : []),
                {
                    title: "Manage groups",
                    type: "shortcut" as const,
                    action: (args: { setOpen: (v: boolean) => void }) => {
                        args.setOpen(false);
                        navigate("/groups");
                    },
                },
                ...props.noteGroups.map((g): CommandItemTypes => ({
                    title: `Group: ${g.title}`,
                    type: "shortcut",
                    action: (args) => {
                        args.setOpen(false);
                        navigate(`/groups/${g.id}`);
                    },
                })),
            ],
        };

        const installerGroup: CommandItemTypes | null = isElectron()
            ? {
                  title: "Installers",
                  type: "group",
                  items: [
                      {
                          title: "Install CLI",
                          type: "shortcut",
                          action: async (args) => {
                              args.setOpen(false);
                              notificationRef.current?.(<span>Downloading the CLI…</span>, {
                                  theme: "info",
                                  closable: true,
                                  timeout: 4000,
                              });
                              const result = await window.electronAPI.app.installCli();
                              if (result.success) {
                                  notificationRef.current?.(<span>CLI installed at {result.installPath}</span>, {
                                      theme: "success",
                                      closable: true,
                                      timeout: 4000,
                                  });
                              } else {
                                  notificationRef.current?.(<span>Failed to install CLI: {result.error}</span>, {
                                      theme: "danger",
                                      closable: true,
                                      timeout: 6000,
                                  });
                              }
                          },
                      },
                  ],
              }
            : null;

        const gitDirectory = isElectron() ? SettingsService.load().directory : null;
        const gitGroup: CommandItemTypes | null = gitDirectory
            ? {
                  title: "Git",
                  type: "group",
                  items: [
                      {
                          title: "[git] Commit & push",
                          type: "shortcut",
                          action: (args) => {
                              args.setOpen(false);
                              setTimeout(() => uiDispatch.openGitDialog(), 50);
                          },
                      },
                  ],
              }
            : null;

        return availableCommands([
            notesItem,
            templateItem,
            noteGroupsItem,
            ...(gitGroup ? [gitGroup] : []),
            ...(installerGroup ? [installerGroup] : []),
            ...otherStuff,
        ]);
    }, [
        props.commander,
        props.noteGroups,
        props.note,
        props.notes,
        props.tabs,
        noteGroup,
        openedTabsGroup,
        layoutDispatch,
        closeTabsSequentially,
        createNewTerminal,
        navigate,
        dispatch,
        commands,
        openNote,
        templates,
    ]);

    return (
        <CommandPalette
            commands={options}
            open={props.commander.enabled}
            onChangeVisibility={dispatch.commander}
            footer={
                <div className="flex min-w-full items-center justify-between text-sm text-disabled">
                    Version: {version}
                    <GithubProjectLink />
                </div>
            }
        />
    );
};
