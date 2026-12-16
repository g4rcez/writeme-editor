import { contextBridge, ipcRenderer } from "electron";
import type { AICredentialStorageStatus } from "./ipc/ai-setup.ipc";
import type { DatabaseCollection, DatabaseRecord } from "./main-process/database-schema";
import type { Note } from "./store/note";
import type { GitPushResult, GitStatusResult } from "./types/git";
import type {
    DirectoryAccessResult,
    FileSearchEvent,
    FileSearchStartResult,
    LineSearchEvent,
    LineSearchRequest,
    ReadDirResult,
} from "./types/tree";
import { FEATURES } from "./lib/build-features";

const electronAPI = {
    env: {
        getHome: () => ipcRenderer.invoke("env:getHome"),
    },
    app: {
        openQuickNote: () => ipcRenderer.invoke("app:openQuickNote"),
        showWindow: () => ipcRenderer.invoke("app:show-window"),
        openFloatingEditor: () => ipcRenderer.invoke("app:openFloatingEditor"),
        hideToTray: () => ipcRenderer.invoke("app:hideToTray"),
        getSystemAccentColor: () => ipcRenderer.invoke("app:get-system-accent-color"),
        getLaunchWorkspace: () => ipcRenderer.invoke("app:get-launch-workspace"),
        setLaunchWorkspace: (workspacePath: string | null) =>
            ipcRenderer.invoke("app:set-launch-workspace", workspacePath),
        onSystemAccentColorChange: (callback: (color: string) => void) => {
            const handler = (_: Electron.IpcRendererEvent, color: string) => callback(color);
            ipcRenderer.on("app:system-accent-color-changed", handler);
            return () => ipcRenderer.removeListener("app:system-accent-color-changed", handler);
        },
        chdir: (dir: string) => ipcRenderer.invoke("app:chdir", dir),
        notifyFileClosed: (requestId: string) => ipcRenderer.invoke("app:file-closed", requestId),
        isCliEditorFile: (filePath: string) => ipcRenderer.invoke("app:is-cli-editor-file", filePath),
        rendererReady: (workspacePath: string | null) => ipcRenderer.invoke("app:renderer-ready", workspacePath),
        updateShortcut: (shortcut: string) => ipcRenderer.invoke("app:update-shortcut", shortcut),
        updateMathShortcut: (shortcut: string) => ipcRenderer.invoke("app:update-math-shortcut", shortcut),
        updateFloatingEditorShortcut: (shortcut: string) =>
            ipcRenderer.invoke("app:update-floating-editor-shortcut", shortcut),
        openFolder: (folderPath: string) => ipcRenderer.invoke("app:open-folder", { folderPath }),
        installCli: () => ipcRenderer.invoke("app:install-cli"),
    },
    onOpenFolder: (callback: (data: { folderPath: string }) => void) => {
        const handler = (_: Electron.IpcRendererEvent, data: { folderPath: string }) => callback(data);
        ipcRenderer.on("app:open-folder", handler);
        return () => ipcRenderer.removeListener("app:open-folder", handler);
    },
    onQuicknoteOpen: (callback: () => void) => {
        ipcRenderer.on("quicknote:open", callback);
        return () => ipcRenderer.removeListener("quicknote:open", callback);
    },
    onNavigate: (callback: (pathname: string) => void) => {
        const handler = (_: Electron.IpcRendererEvent, pathname: string) => callback(pathname);
        ipcRenderer.on("app:navigate", handler);
        return () => ipcRenderer.removeListener("app:navigate", handler);
    },
    onOpenFile: (callback: (data: { filePath: string; wait: boolean; requestId: string }) => void) => {
        const handler = (_: Electron.IpcRendererEvent, data: { filePath: string; wait: boolean; requestId: string }) =>
            callback(data);
        ipcRenderer.on("app:open-file", handler);
        return () => ipcRenderer.removeListener("app:open-file", handler);
    },
    notes: {
        clipboard: async () => {
            return ipcRenderer.invoke("notes:clipboard");
        },
        clipboardImage: async () => {
            return ipcRenderer.invoke("notes:clipboardImage");
        },
    },
    fs: {
        chooseDirectory: async (): Promise<string | null> => {
            return ipcRenderer.invoke("fs:chooseDirectory");
        },
        chooseObsidianVault: async (): Promise<string | null> => {
            return ipcRenderer.invoke("fs:chooseObsidianVault");
        },
        requestDirectoryAccess: async (dirPath: string): Promise<DirectoryAccessResult> => {
            return ipcRenderer.invoke("fs:requestDirectoryAccess", dirPath);
        },
        writeFile: async (filePath: string, content: string) => {
            return ipcRenderer.invoke("fs:writeFile", filePath, content);
        },
        createFile: async (filePath: string, content: string) => ipcRenderer.invoke("fs:createFile", filePath, content),
        compareAndWriteFile: async (filePath: string, expectedContent: string, content: string) =>
            ipcRenderer.invoke("fs:compareAndWriteFile", filePath, expectedContent, content),
        copyFile: async (sourcePath: string, targetPath: string) => {
            return ipcRenderer.invoke("fs:copyFile", sourcePath, targetPath);
        },
        writeImage: async (filePath: string, base64Data: string) => {
            return ipcRenderer.invoke("fs:writeImage", filePath, base64Data);
        },
        readFile: async (filePath: string) => {
            return ipcRenderer.invoke("fs:readFile", filePath);
        },
        readBinaryFile: async (filePath: string) => {
            return ipcRenderer.invoke("fs:readBinaryFile", filePath);
        },
        writeBinaryFile: async (filePath: string, data: Uint8Array): Promise<{ success: boolean; error?: string }> =>
            ipcRenderer.invoke("fs:writeBinaryFile", filePath, data),
        statFile: async (filePath: string) => {
            return ipcRenderer.invoke("fs:statFile", filePath);
        },
        recentWorkspaceExists: async (dirPath: string): Promise<boolean> =>
            ipcRenderer.invoke("fs:recentWorkspaceExists", dirPath),
        mkdir: async (dirPath: string) => {
            return ipcRenderer.invoke("fs:mkdir", dirPath);
        },
        deleteFile: async (filePath: string) => {
            return ipcRenderer.invoke("fs:deleteFile", filePath);
        },
        moveFile: async (oldPath: string, newPath: string) => {
            return ipcRenderer.invoke("fs:moveFile", oldPath, newPath);
        },
        readDir: async (dirPath: string): Promise<ReadDirResult> => {
            return ipcRenderer.invoke("fs:readDir", dirPath);
        },
        startFileSearch: async (rootPath: string, query: string, requestId: string): Promise<FileSearchStartResult> => {
            return ipcRenderer.invoke("fs:searchFiles:start", { rootPath, query, requestId });
        },
        cancelFileSearch: async (requestId: string): Promise<{ success: true }> => {
            return ipcRenderer.invoke("fs:searchFiles:cancel", requestId);
        },
        onFileSearchEvent: (callback: (data: FileSearchEvent) => void) => {
            const handler = (_event: Electron.IpcRendererEvent, data: FileSearchEvent) => callback(data);
            ipcRenderer.on("fs:file-search", handler);
            return () => ipcRenderer.removeListener("fs:file-search", handler);
        },
        startLineSearch: async (request: LineSearchRequest): Promise<FileSearchStartResult> => {
            return ipcRenderer.invoke("fs:searchLines:start", request);
        },
        cancelLineSearch: async (requestId: string): Promise<{ success: true }> => {
            return ipcRenderer.invoke("fs:searchLines:cancel", requestId);
        },
        onLineSearchEvent: (callback: (data: LineSearchEvent) => void) => {
            const handler = (_event: Electron.IpcRendererEvent, data: LineSearchEvent) => callback(data);
            ipcRenderer.on("fs:line-search", handler);
            return () => ipcRenderer.removeListener("fs:line-search", handler);
        },
        readDirRecursive: async (
            dirPath: string,
            maxDepth?: number,
            includeAllFiles?: boolean,
            includeStats?: boolean,
        ): Promise<{
            success: boolean;
            files: Array<{ name: string; path: string; relativePath: string; lastModified?: Date; fileSize?: number }>;
            error?: string;
        }> => {
            return ipcRenderer.invoke("fs:readDirRecursive", dirPath, maxDepth, includeAllFiles, includeStats);
        },
        openFileOrDirectory: async (): Promise<{
            path: string;
            isDirectory: boolean;
        } | null> => {
            return ipcRenderer.invoke("fs:openFileOrDirectory");
        },
        onFileChanged: (callback: (data: { filePath: string }) => void) => {
            const handler = (_: Electron.IpcRendererEvent, data: { filePath: string }) => callback(data);
            ipcRenderer.on("fs:file-changed", handler);
            return () => ipcRenderer.removeListener("fs:file-changed", handler);
        },
        onDirChanged: (callback: (data: { dirPath: string }) => void) => {
            const handler = (_: Electron.IpcRendererEvent, data: { dirPath: string }) => callback(data);
            ipcRenderer.on("fs:dir-changed", handler);
            return () => ipcRenderer.removeListener("fs:dir-changed", handler);
        },
        startWatcher: (directory: string) => ipcRenderer.invoke("fs:watcher:start", directory),
    },
    db: {
        get: (table: DatabaseCollection, id: string) => ipcRenderer.invoke("db:get", table, id),
        getAll: (table: DatabaseCollection) => ipcRenderer.invoke("db:getAll", table),
        save: (table: DatabaseCollection, item: unknown) => ipcRenderer.invoke("db:save", table, item),
        migrateCollection: (table: DatabaseCollection, records: Array<unknown>) =>
            ipcRenderer.invoke("db:migrateCollection", table, records),
        verifyCollection: (table: DatabaseCollection, records: Array<unknown>) =>
            ipcRenderer.invoke("db:verifyCollection", table, records),
        delete: (table: DatabaseCollection, id: string) => ipcRenderer.invoke("db:delete", table, id),
        count: (table: DatabaseCollection) => ipcRenderer.invoke("db:count", table),
        notes: {
            getLatestQuicknote: () => ipcRenderer.invoke("db:notes:getLatestQuicknote"),
            getQuicknoteByDate: (start: string, end: string) =>
                ipcRenderer.invoke("db:notes:getQuicknoteByDate", start, end),
            getRecentNotes: (limit: number, workspacePath: string | null) =>
                ipcRenderer.invoke("db:notes:getRecentNotes", limit, workspacePath),
            getTemplates: () => ipcRenderer.invoke("db:notes:getTemplates"),
            getByFilePath: (filePath: string) => ipcRenderer.invoke("db:notes:getByFilePath", filePath),
            softDelete: (id: string, deletedAt: string) => ipcRenderer.invoke("db:notes:softDelete", id, deletedAt),
            hardDelete: (id: string) => ipcRenderer.invoke("db:notes:hardDelete", id),
            restore: (id: string) => ipcRenderer.invoke("db:notes:restore", id),
            getTrashed: () => ipcRenderer.invoke("db:notes:getTrashed"),
            moveToTrash: (id: string, trashPath: string, originalFilePath: string | null, deletedAt: string) =>
                ipcRenderer.invoke("db:notes:moveToTrash", id, trashPath, originalFilePath, deletedAt),
            restoreFromTrash: (id: string) => ipcRenderer.invoke("db:notes:restoreFromTrash", id),
            updateContent: (id: string, content: string, fileSize: number, updatedAt: string, updatedBy: string) =>
                ipcRenderer.invoke("db:notes:updateContent", id, content, fileSize, updatedAt, updatedBy),
            updateMetadata: (id: string, metadata: Record<string, unknown>) =>
                ipcRenderer.invoke("db:notes:updateMetadata", id, metadata),
            updateContentIfUnchanged: (
                id: string,
                expected: { title: string; updatedAt: string; content: string },
                content: string,
                updatedAt: string,
                updatedBy: string,
            ) => ipcRenderer.invoke("db:notes:updateContentIfUnchanged", id, expected, content, updatedAt, updatedBy),
            getHistory: (noteId: string) => ipcRenderer.invoke("db:notes:getHistory", noteId),
            saveSnapshot: (noteId: string, content: string, createdAt: string) =>
                ipcRenderer.invoke("db:notes:saveSnapshot", noteId, content, createdAt),
        },
        tabs: {
            updateOrder: (tabs: Array<any>) => ipcRenderer.invoke("db:tabs:updateOrder", tabs),
            deleteByNoteId: (noteId: string) => ipcRenderer.invoke("db:tabs:deleteByNoteId", noteId),
        },
        hashtags: {
            sync: (filename: string, tags: Array<string>) => ipcRenderer.invoke("db:hashtags:sync", filename, tags),
        },
        noteGroups: {
            getByNoteId: (noteId: string) => ipcRenderer.invoke("db:noteGroups:getByNoteId", noteId),
            delete: (id: string) => ipcRenderer.invoke("db:noteGroups:delete", id),
        },
        noteGroupMembers: {
            getByGroupId: (groupId: string) => ipcRenderer.invoke("db:noteGroupMembers:getByGroupId", groupId),
            reorder: (members: Array<{ id: string; order: number }>) =>
                ipcRenderer.invoke("db:noteGroupMembers:reorder", members),
            deleteByNoteId: (noteId: string) => ipcRenderer.invoke("db:noteGroupMembers:deleteByNoteId", noteId),
            deleteByGroupId: (groupId: string) => ipcRenderer.invoke("db:noteGroupMembers:deleteByGroupId", groupId),
        },
    },
    execution: {
        resolve: (command: string) => ipcRenderer.invoke("execution:resolve", command),
        run: (command: string, args: Array<string> = [], code: string) =>
            ipcRenderer.invoke("execution:run", command, args, code),
    },
    git: {
        status: (dir: string) => ipcRenderer.invoke("git:status", dir),
        commitAndPush: (dir: string, message: string) => ipcRenderer.invoke("git:commitAndPush", dir, message),
        diff: (dir: string) => ipcRenderer.invoke("git:diff", dir) as Promise<string>,
    },
    ai: {
        query: (params: { commandTemplate: string; prompt: string; selection: string; context: string }) =>
            ipcRenderer.send("ai:query", params),
        stop: () => ipcRenderer.send("ai:stop"),
        onChunk: (callback: (data: { chunk: string }) => void) => {
            ipcRenderer.on("ai:chunk", (_, data) => callback(data));
            return () => ipcRenderer.removeAllListeners("ai:chunk");
        },
        onDone: (callback: (data: { code: number | null }) => void) => {
            ipcRenderer.on("ai:done", (_, data) => callback(data));
            return () => ipcRenderer.removeAllListeners("ai:done");
        },
        onError: (callback: (data: { error: string }) => void) => {
            ipcRenderer.on("ai:error", (_, data) => callback(data));
            return () => ipcRenderer.removeAllListeners("ai:error");
        },
        getConfigs: () => ipcRenderer.invoke("ai:get-configs"),
        saveConfig: (config: any) => ipcRenderer.invoke("ai:save-config", config),
        deleteConfig: (id: string) => ipcRenderer.invoke("ai:delete-config", id),
        getChats: (noteId?: string) => ipcRenderer.invoke("ai:get-chats", noteId),
        saveChat: (chat: any) => ipcRenderer.invoke("ai:save-chat", chat),
        getMessages: (chatId: string) => ipcRenderer.invoke("ai:get-messages", chatId),
        saveMessage: (message: any) => ipcRenderer.invoke("ai:save-message", message),
        clearMessages: (chatId: string) => ipcRenderer.invoke("ai:clear-messages", chatId),
        test: () => ipcRenderer.invoke("ai:test"),
        saveCredentials: (creds: any) => ipcRenderer.invoke("ai:save-credentials", creds),
        migrateCredentials: (creds: unknown) => ipcRenderer.invoke("ai:migrate-credentials", creds),
        loadCredentials: (adapterId: string) => ipcRenderer.invoke("ai:load-credentials", adapterId),
        clearCredentials: (adapterId: string) => ipcRenderer.invoke("ai:clear-credentials", adapterId),
        startOAuth: (authUrl: string) => ipcRenderer.invoke("ai:oauth-start", authUrl) as Promise<void>,
        getProxyToken: (): Promise<string> => ipcRenderer.invoke("ai:proxy-token"),
        prepareCredentialStorage: (): Promise<void> => ipcRenderer.invoke("ai:prepare-credential-storage"),
        getCredentialStorageStatus: (): Promise<AICredentialStorageStatus> =>
            ipcRenderer.invoke("ai:credential-storage-status"),
        copyDeviceCode: (code: string): Promise<void> => ipcRenderer.invoke("ai:copy-device-code", code),
    },
    terminal: {
        spawn: (id: string, cwd?: string) => ipcRenderer.send("terminal:spawn", id, cwd),
        write: (id: string, data: string) => ipcRenderer.send("terminal:write", id, data),
        resize: (id: string, cols: number, rows: number) => ipcRenderer.send("terminal:resize", id, cols, rows),
        kill: (id: string) => ipcRenderer.send("terminal:kill", id),
        onData: (callback: (data: { id: string; data: string }) => void) => {
            const handler = (_: any, data: { id: string; data: string }) => callback(data);
            ipcRenderer.on("terminal:data", handler);
            return () => ipcRenderer.removeListener("terminal:data", handler);
        },
        onExit: (callback: (data: { id: string; exitCode?: number; signal?: number }) => void) => {
            const handler = (_: any, data: { id: string; exitCode?: number; signal?: number }) => callback(data);
            ipcRenderer.on("terminal:exit", handler);
            return () => ipcRenderer.removeListener("terminal:exit", handler);
        },
    },
    contextMenu: {
        showExplorer: (filePath: string, isDirectory: boolean) =>
            ipcRenderer.invoke("context-menu:explorer", filePath, isDirectory),
        showLink: (text: string, url: string, x?: number, y?: number) =>
            ipcRenderer.invoke("context-menu:link", text, url, x, y),
    },
    writingAssistant: {
        onImproveSelectedText: (callback: () => void) => {
            const handler = (): void => callback();
            ipcRenderer.on("writing-assistant:improve-selection", handler);
            return () => ipcRenderer.removeListener("writing-assistant:improve-selection", handler);
        },
    },
    readItLater: {
        fetchUrl: (url: string) =>
            ipcRenderer.invoke("read-it-later:fetch", url) as Promise<{
                success: boolean;
                html?: string;
                error?: string;
            }>,
    },
    onContextMenuAction: (callback: (data: { action: string; filePath: string; isDirectory?: boolean }) => void) => {
        const handler = (
            _: Electron.IpcRendererEvent,
            data: { action: string; filePath: string; isDirectory?: boolean },
        ) => callback(data);
        ipcRenderer.on("context-menu:action", handler);
        return () => ipcRenderer.removeListener("context-menu:action", handler);
    },
};

if (!FEATURES.ai) {Reflect.deleteProperty(electronAPI, "ai");}
if (!FEATURES.terminal) {Reflect.deleteProperty(electronAPI, "terminal");}
if (!FEATURES.codeExecution) {Reflect.deleteProperty(electronAPI, "execution");}
if (!FEATURES.git) {Reflect.deleteProperty(electronAPI, "git");}
if (!FEATURES.cli) {Reflect.deleteProperty(electronAPI.app, "installCli");}
contextBridge.exposeInMainWorld("electronAPI", electronAPI);

declare global {
    interface Window {
        electronAPI: {
            env: {
                getHome(): Promise<string>;
            };
            app: {
                openQuickNote(): Promise<void>;
                showWindow(): Promise<void>;
                openFloatingEditor(): Promise<void>;
                hideToTray(): Promise<boolean>;
                getSystemAccentColor(): Promise<string | null>;
                getLaunchWorkspace(): Promise<string | null>;
                setLaunchWorkspace(workspacePath: string | null): Promise<boolean>;
                onSystemAccentColorChange(callback: (color: string) => void): () => void;
                chdir(dir: string): Promise<{ success: boolean; error?: string }>;
                notifyFileClosed(requestId: string): Promise<boolean>;
                isCliEditorFile(filePath: string): Promise<boolean>;
                rendererReady(workspacePath: string | null): Promise<boolean>;
                updateShortcut(shortcut: string): Promise<{ success: boolean; error?: string }>;
                updateMathShortcut(shortcut: string): Promise<{ success: boolean; error?: string }>;
                updateFloatingEditorShortcut(shortcut: string): Promise<{ success: boolean; error?: string }>;
                openFolder(folderPath: string): Promise<boolean>;
                installCli(): Promise<
                    | {
                          success: true;
                          installPath: string;
                          sourcePath: string;
                          mode: "cmd" | "symlink";
                      }
                    | { success: false; error: string }
                >;
            };
            onQuicknoteOpen(callback: () => void): () => void;
            onNavigate(callback: (pathname: string) => void): () => void;
            onOpenFile(callback: (data: { filePath: string; wait: boolean; requestId: string }) => void): () => void;
            onOpenFolder(callback: (data: { folderPath: string }) => void): () => void;
            notes: {
                clipboard(): Promise<string>;
                clipboardImage(): Promise<string | null>;
            };
            fs: {
                chooseDirectory(): Promise<string | null>;
                chooseObsidianVault(): Promise<string | null>;
                requestDirectoryAccess(dirPath: string): Promise<DirectoryAccessResult>;
                writeFile(filePath: string, content: string): Promise<any>;
                createFile(
                    filePath: string,
                    content: string,
                ): Promise<{
                    success: boolean;
                    exists?: boolean;
                    fileSize?: number;
                    lastModified?: Date;
                    error?: string;
                }>;
                compareAndWriteFile(
                    filePath: string,
                    expectedContent: string,
                    content: string,
                ): Promise<{
                    success: boolean;
                    stale?: boolean;
                    fileSize?: number;
                    lastModified?: Date;
                    error?: string;
                }>;
                copyFile(sourcePath: string, targetPath: string): Promise<any>;
                readFile(filePath: string): Promise<any>;
                readBinaryFile(filePath: string): Promise<{ success: boolean; data?: Uint8Array; error?: string }>;
                writeBinaryFile(filePath: string, data: Uint8Array): Promise<{ success: boolean; error?: string }>;
                statFile(filePath: string): Promise<any>;
                recentWorkspaceExists(dirPath: string): Promise<boolean>;
                mkdir(dirPath: string): Promise<any>;
                deleteFile(filePath: string): Promise<any>;
                moveFile(oldPath: string, newPath: string): Promise<any>;
                readDir(dirPath: string): Promise<ReadDirResult>;
                startFileSearch(rootPath: string, query: string, requestId: string): Promise<FileSearchStartResult>;
                cancelFileSearch(requestId: string): Promise<{ success: true }>;
                onFileSearchEvent(callback: (data: FileSearchEvent) => void): () => void;
                startLineSearch(request: LineSearchRequest): Promise<FileSearchStartResult>;
                cancelLineSearch(requestId: string): Promise<{ success: true }>;
                onLineSearchEvent(callback: (data: LineSearchEvent) => void): () => void;
                writeImage(
                    filePath: string,
                    base64Data: string,
                ): Promise<{ success: boolean; filePath?: string; error?: string }>;
                readDirRecursive(
                    dirPath: string,
                    maxDepth?: number,
                    includeAllFiles?: boolean,
                    includeStats?: boolean,
                ): Promise<{
                    success: boolean;
                    files: Array<{
                        name: string;
                        path: string;
                        relativePath: string;
                        lastModified?: Date;
                        fileSize?: number;
                    }>;
                    error?: string;
                }>;
                openFileOrDirectory(): Promise<{
                    path: string;
                    isDirectory: boolean;
                } | null>;
                onFileChanged(callback: (data: { filePath: string }) => void): () => void;
                onDirChanged(callback: (data: { dirPath: string }) => void): () => void;
                startWatcher(directory: string): Promise<void>;
            };
            db: {
                get<T>(table: DatabaseCollection, id: string): Promise<T | undefined>;
                getAll<T>(table: DatabaseCollection): Promise<Array<T>>;
                save<C extends DatabaseCollection>(table: C, item: unknown): Promise<DatabaseRecord<C>>;
                migrateCollection(
                    table: DatabaseCollection,
                    records: Array<unknown>,
                ): Promise<{
                    found: number;
                    imported: number;
                    updated: number;
                    identical: number;
                    skipped: number;
                }>;
                verifyCollection(
                    table: DatabaseCollection,
                    records: Array<unknown>,
                ): Promise<{
                    sourceCount: number;
                    destinationCount: number;
                    matched: number;
                }>;
                delete(table: DatabaseCollection, id: string): Promise<void>;
                count(table: DatabaseCollection): Promise<number>;
                notes: {
                    getLatestQuicknote(): Promise<any>;
                    getQuicknoteByDate(start: string, end: string): Promise<any>;
                    getRecentNotes(limit: number, workspacePath: string | null): Promise<Array<Note>>;
                    getTemplates(): Promise<Array<any>>;
                    getByFilePath(filePath: string): Promise<Note | null>;
                    softDelete(id: string, deletedAt: string): Promise<void>;
                    hardDelete(id: string): Promise<void>;
                    restore(id: string): Promise<void>;
                    getTrashed(): Promise<Array<any>>;
                    moveToTrash(
                        id: string,
                        trashPath: string,
                        originalFilePath: string | null,
                        deletedAt: string,
                    ): Promise<void>;
                    restoreFromTrash(id: string): Promise<void>;
                    updateMetadata(id: string, metadata: Record<string, unknown>): Promise<void>;
                    updateContent(
                        id: string,
                        content: string,
                        fileSize: number,
                        updatedAt: string,
                        updatedBy: string,
                    ): Promise<void>;
                    updateContentIfUnchanged(
                        id: string,
                        expected: { title: string; updatedAt: string; content: string },
                        content: string,
                        updatedAt: string,
                        updatedBy: string,
                    ): Promise<Record<string, unknown> | null>;
                    getHistory(noteId: string): Promise<Array<unknown>>;
                    saveSnapshot(noteId: string, content: string, createdAt: string): Promise<void>;
                };
                tabs: {
                    updateOrder(tabs: Array<any>): Promise<void>;
                    deleteByNoteId(noteId: string): Promise<void>;
                };
                hashtags: {
                    sync(filename: string, tags: Array<string>): Promise<void>;
                };
                noteGroups: {
                    getByNoteId(noteId: string): Promise<Array<any>>;
                    delete(id: string): Promise<void>;
                };
                noteGroupMembers: {
                    getByGroupId(groupId: string): Promise<Array<any>>;
                    reorder(members: Array<{ id: string; order: number }>): Promise<void>;
                    deleteByNoteId(noteId: string): Promise<void>;
                    deleteByGroupId(groupId: string): Promise<void>;
                };
            };
            execution: {
                resolve(command: string): Promise<string | null>;
                run(
                    command: string,
                    args: Array<string> | undefined,
                    code: string,
                ): Promise<{ stdout: string; stderr: string; exitCode: number | null }>;
            };
            git: {
                status(dir: string): Promise<GitStatusResult>;
                commitAndPush(dir: string, message: string): Promise<GitPushResult>;
                diff(dir: string): Promise<string>;
            };
            ai: {
                query(params: {
                    commandTemplate: string;
                    prompt: string;
                    selection: string;
                    context: string;
                    systemPrompt: string;
                }): void;
                stop(): void;
                onChunk(callback: (data: { chunk: string }) => void): () => void;
                onDone(callback: (data: { code: number | null }) => void): () => void;
                onError(callback: (data: { error: string }) => void): () => void;
                getConfigs(): Promise<Array<any>>;
                saveConfig(config: any): Promise<void>;
                deleteConfig(id: string): Promise<void>;
                getChats(noteId?: string): Promise<Array<any>>;
                saveChat(chat: any): Promise<void>;
                getMessages(chatId: string): Promise<Array<any>>;
                saveMessage(message: any): Promise<void>;
                clearMessages(chatId: string): Promise<void>;
                saveCredentials(creds: any): Promise<void>;
                migrateCredentials(creds: unknown): Promise<{
                    status: "imported" | "updated" | "identical" | "skipped";
                }>;
                loadCredentials(adapterId: string): Promise<any | null>;
                clearCredentials(adapterId: string): Promise<void>;
                startOAuth(authUrl: string): Promise<void>;
                getProxyToken(): Promise<string>;
                prepareCredentialStorage(): Promise<void>;
                getCredentialStorageStatus(): Promise<AICredentialStorageStatus>;
                copyDeviceCode(code: string): Promise<void>;
            };
            terminal: {
                spawn(id: string, cwd?: string): void;
                write(id: string, data: string): void;
                resize(id: string, cols: number, rows: number): void;
                kill(id: string): void;
                onData(callback: (data: { id: string; data: string }) => void): () => void;
                onExit(callback: (data: { id: string; exitCode?: number; signal?: number }) => void): () => void;
            };
            contextMenu: {
                showExplorer(filePath: string, isDirectory: boolean): Promise<void>;
                showLink(text: string, url: string, x?: number, y?: number): Promise<void>;
            };
            writingAssistant: {
                onImproveSelectedText(callback: () => void): () => void;
            };
            onContextMenuAction(
                callback: (data: { action: string; filePath: string; isDirectory?: boolean }) => void,
            ): () => void;
            readItLater: {
                fetchUrl(url: string): Promise<{
                    success: boolean;
                    html?: string;
                    error?: string;
                }>;
            };
        };
    }
}
