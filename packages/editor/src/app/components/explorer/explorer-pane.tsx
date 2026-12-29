import { Button, css, Input } from "@g4rcez/components";
import { FilePlusIcon } from "@phosphor-icons/react/dist/csr/FilePlus";
import { FolderOpenIcon } from "@phosphor-icons/react/dist/csr/FolderOpen";
import { FolderPlusIcon } from "@phosphor-icons/react/dist/csr/FolderPlus";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { type KeyboardEvent, useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { TreeNode } from "@/types/tree";
import { useLayoutStore } from "@/app/contexts/layout-context";
import { migrateWebOnlyNotesToDirectory } from "@/app/lib/open-directory-as-workspace";
import { MEDIA_EXTENSION_MAP, type MediaExtension } from "@/lib/file-kind";
import { isElectron } from "@/lib/is-electron";
import { globalDispatch, repositories, useGlobalStore } from "@/store/global.store";
import { Note, NoteType } from "@/store/note";
import { useUIStore } from "@/store/ui.store";
import { getWorkspaceDocumentTitle, isWorkspaceDocumentFile } from "@/types/workspace-files";
import { handleListFilterKeys, LIST_FILTER_PROPS } from "../list-filter-keys";
import { NoteListSidebar } from "../note-list/note-list-sidebar";
import { TreeView, type TreeCreateRequest } from "../tree-view";

type ExplorerPaneProps = {
    /** Inside the sidebar column: no title row, and the column scrolls instead of the tree. */
    embedded?: boolean;
};

const createActionClass =
    "writeme-sidebar-create-action flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export const ExplorerPane = ({ embedded = false }: ExplorerPaneProps = {}) => {
    const [state] = useGlobalStore();
    const [{ searchQuery }, layoutDispatch] = useLayoutStore((currentState) => ({
        searchQuery: currentState.searchQuery,
    }));
    const [, uiDispatch] = useUIStore();
    const [createRequest, setCreateRequest] = useState<TreeCreateRequest | null>(null);
    const map = new Map(state.notes.map((x) => [x.filePath!, x]));
    const navigate = useNavigate();

    const requestRootCreate = useCallback((kind: TreeCreateRequest["kind"]) => {
        setCreateRequest((previous) => ({
            id: (previous?.id ?? 0) + 1,
            kind,
        }));
    }, []);

    const handleNewFile = useCallback(
        async (targetPath: string): Promise<boolean> => {
            try {
                const writeResult = await window.electronAPI.fs.writeFile(targetPath, "");
                if (!writeResult?.success) {return false;}
                const title = getWorkspaceDocumentTitle(targetPath.substring(targetPath.lastIndexOf("/") + 1));
                const note = Note.new(title, "");
                note.filePath = targetPath;
                await repositories.notes.save(note);
                const updatedNotes = await repositories.notes.list();
                globalDispatch.notes(updatedNotes);
                navigate(`/note/${note.id}`);
                return true;
            } catch {
                return false;
            }
        },
        [navigate],
    );

    const handleNewFolder = useCallback(async (targetPath: string): Promise<boolean> => {
        try {
            const result = await window.electronAPI.fs.mkdir(targetPath);
            return Boolean(result?.success);
        } catch {
            return false;
        }
    }, []);

    const handleMove = useCallback(
        async (sourceNode: TreeNode, _targetDirectoryPath: string, destinationPath: string): Promise<boolean> => {
            try {
                const result = await window.electronAPI.fs.moveFile(sourceNode.path, destinationPath);
                if (!result?.success) {return false;}

                const allNotes = await repositories.notes.getAll();
                const movedNotes = allNotes.filter((note) => {
                    if (!note.filePath) {return false;}
                    return sourceNode.type === "directory"
                        ? note.filePath === sourceNode.path || note.filePath.startsWith(sourceNode.path + "/")
                        : note.filePath === sourceNode.path;
                });

                for (const note of movedNotes) {
                    note.filePath =
                        sourceNode.type === "directory"
                            ? destinationPath + note.filePath!.slice(sourceNode.path.length)
                            : destinationPath;
                    await repositories.notes.save(note);
                }

                const updatedNotes = await repositories.notes.list();
                globalDispatch.notes(updatedNotes);
                const activeNote = state.note;
                if (activeNote?.filePath) {
                    const updatedActiveNote = updatedNotes.find((note) => note.id === activeNote.id);
                    if (updatedActiveNote) {globalDispatch.setNote(updatedActiveNote);}
                }
                return true;
            } catch (error) {
                console.error("Error moving:", error);
                return false;
            }
        },
        [state.note],
    );

    const handleDelete = useCallback(async (node: TreeNode): Promise<boolean> => {
        const isDir = node.type === "directory";
        try {
            if (!isDir) {
                const allNotes = await repositories.notes.list();
                const existingNote = allNotes.find((n) => n.filePath === node.path);
                if (existingNote) {
                    await globalDispatch.deleteNote(existingNote.id);
                    return true;
                }
            } else {
                const allNotes = await repositories.notes.list();
                const notesInDir = allNotes.filter((n) => n.filePath?.startsWith(node.path + "/"));
                for (const note of notesInDir) {
                    await globalDispatch.deleteNote(note.id);
                }
            }
            const result = await window.electronAPI.fs.deleteFile(node.path);
            return typeof result === "object" && result !== null ? result.success : result === true;
        } catch (error) {
            console.error("Error deleting:", error);
            return false;
        }
    }, []);

    const handleTreeRootContextMenu = useCallback(
        (e: React.MouseEvent) => {
            if (!state.explorerRoot) {return;}
            e.preventDefault();
            window.electronAPI.contextMenu.showExplorer(state.explorerRoot, true);
        },
        [state.explorerRoot],
    );

    const handleChooseDirectory = async () => {
        const path = await window.electronAPI.fs.chooseDirectory();
        if (path) {
            await migrateWebOnlyNotesToDirectory(path);
            await globalDispatch.switchWorkspace(path);
        }
    };

    const onFileSelect = async (node: TreeNode) => {
        const extension = node.extension?.toLowerCase();
        if (node.type === "file" && extension && isWorkspaceDocumentFile(node.name)) {
            const allNotes = await repositories.notes.list();
            let note = allNotes.find((n) => n.filePath === node.path);
            if (!note) {
                const result = await window.electronAPI.fs.readFile(node.path);
                if (!result?.success || typeof result.content !== "string") {return;}
                note = Note.new(getWorkspaceDocumentTitle(node.name), result.content);
                note.setFilePath(node.path, result.lastModified ? new Date(result.lastModified) : new Date());
                note.fileSize = typeof result.fileSize === "number" ? result.fileSize : result.content.length;
                await repositories.notes.save(note);
                const updatedNotes = await repositories.notes.list();
                globalDispatch.notes(updatedNotes);
            }
            navigate(`/note/${note.id}`);
        } else if (node.type === "file" && extension === ".json") {
            const allNotes = await repositories.notes.list();
            let note = allNotes.find((n) => n.filePath === node.path);
            if (!note) {
                const result = await window.electronAPI.fs.readFile(node.path);
                note = Note.new(node.name.replace(".json", ""), result.content || "", NoteType.json);
                note.filePath = node.path;
                await repositories.notes.save(note);
                const updatedNotes = await repositories.notes.list();
                globalDispatch.notes(updatedNotes);
            }
            navigate(`/note/${note.id}`);
        } else if (node.type === "file" && node.extension && MEDIA_EXTENSION_MAP[node.extension as MediaExtension]) {
            const parentDir = node.path.substring(0, node.path.lastIndexOf("/"));
            const dirResult = await window.electronAPI.fs.readDir(parentDir);
            const siblingMediaFiles = (dirResult?.entries ?? []).filter(
                (entry) =>
                    entry.type === "file" && entry.extension && MEDIA_EXTENSION_MAP[entry.extension as MediaExtension],
            );
            const sources = (
                await Promise.all(
                    siblingMediaFiles.map(async (sibling) => {
                        const { mediaType, mimeType } = MEDIA_EXTENSION_MAP[sibling.extension! as MediaExtension];
                        const result = await window.electronAPI.fs.readBinaryFile(sibling.path);
                        if (!result || result.success === false || !result.data) {return null;}
                        const blobUrl = URL.createObjectURL(
                            new Blob([result.data as any as ArrayBuffer], { type: mimeType }),
                        );
                        return { src: blobUrl, type: mediaType, title: sibling.name };
                    }),
                )
            ).filter((s): s is NonNullable<typeof s> => s !== null);
            if (sources.length === 0) {return;}
            const clickedIndex = siblingMediaFiles.findIndex((entry) => entry.path === node.path);
            uiDispatch.openMediaPreview(sources, Math.max(0, clickedIndex));
        }
    };

    if (!isElectron()) {
        return <NoteListSidebar />;
    }

    if (!state.explorerRoot) {
        return (
            <div
                className={css(
                    "flex flex-col items-center justify-center gap-4 px-6 text-center",
                    embedded ? "py-6" : "h-full",
                )}
            >
                <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <FolderOpenIcon size={23} aria-hidden="true" />
                </div>
                <div className="max-w-[220px]">
                    <h3 className="text-sm font-semibold text-foreground">Open a workspace folder</h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        Browse local Markdown files alongside your notes.
                    </p>
                </div>
                <Button onClick={handleChooseDirectory} size="small" className="w-full max-w-[220px]">
                    Open folder
                </Button>
            </div>
        );
    }

    const createButtons = (
        <div className="flex items-center gap-0.5">
            <button
                type="button"
                className={createActionClass}
                title="Create file"
                aria-label="Create file"
                onClick={() => requestRootCreate("file")}
            >
                <FilePlusIcon size={15} aria-hidden="true" />
            </button>
            <button
                type="button"
                className={createActionClass}
                title="Create folder"
                aria-label="Create folder"
                onClick={() => requestRootCreate("directory")}
            >
                <FolderPlusIcon size={15} aria-hidden="true" />
            </button>
        </div>
    );
    const onListKeyDown = (event: KeyboardEvent<HTMLElement>): void =>
        handleListFilterKeys(event, () => layoutDispatch.setSearch(""));
    const filter = (
        <Input
            {...LIST_FILTER_PROPS}
            optionalText=" "
            size={embedded ? "small" : undefined}
            value={searchQuery}
            placeholder="Filter files…"
            onChange={(event) => layoutDispatch.setSearch(event.target.value)}
            right={<MagnifyingGlassIcon className="size-4 text-muted-foreground" aria-hidden="true" />}
        />
    );
    const tree = (
        <TreeView
            map={map}
            onMove={handleMove}
            onDelete={handleDelete}
            onNewFile={handleNewFile}
            searchQuery={searchQuery}
            onFileSelect={onFileSelect}
            createRequest={createRequest}
            onNewFolder={handleNewFolder}
            rootPath={state.explorerRoot}
        />
    );

    if (embedded) {
        return (
            <div className="flex flex-col" onKeyDown={onListKeyDown}>
                <div className="flex shrink-0 items-center gap-1 px-1 pb-1">
                    <div className="min-w-0 flex-1">{filter}</div>
                    {createButtons}
                </div>
                <div
                    data-treeroot="true"
                    onContextMenu={handleTreeRootContextMenu}
                    className="writeme-sidebar-v2-tree pb-2"
                >
                    {tree}
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col" onKeyDown={onListKeyDown}>
            <div className="flex items-center justify-between border-b border-border/40 px-1 py-2">
                <div className="flex min-w-0 items-center gap-2">
                    <h2 className="truncate text-xs font-medium text-foreground">Files</h2>
                </div>
                {createButtons}
            </div>
            <div className="shrink-0 px-1 py-2">{filter}</div>
            <div
                data-treeroot="true"
                onContextMenu={handleTreeRootContextMenu}
                className="writeme-sidebar-v2-tree min-h-0 flex-1 overflow-auto pb-2 scrollbar-hide"
            >
                {tree}
            </div>
        </div>
    );
};
