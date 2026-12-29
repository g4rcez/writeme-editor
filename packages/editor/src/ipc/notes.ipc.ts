import type { Dirent } from "node:fs";
import { BrowserWindow, Menu, MenuItem, app, clipboard, dialog, ipcMain, shell } from "electron";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { isCliEditorFilePath } from "../main-process/cli-file-access";
import { dbManager } from "../main-process/database";
import { searchWorkspaceFiles } from "../main-process/file-search";
import { searchWorkspaceLines } from "../main-process/line-search";
import { FileWatcher } from "../main-process/file-watcher";
import {
    DEFAULT_RECURSIVE_DIRECTORY_DEPTH,
    type DirectoryAccessResult,
    type FileSearchEvent,
    type FileSearchStartResult,
    type LineSearchEvent,
    type LineSearchRequest,
    type TreeNode,
} from "../types/tree";
import { mapConcurrent } from "../lib/map-concurrent";
import { isWorkspaceDocumentFile, WORKSPACE_DOCUMENT_EXTENSIONS } from "../types/workspace-files";

const STAT_CONCURRENCY = 64;

const allowedFilesystemRoots = new Set<string>();
const explicitlyGrantedFilesystemRoots = new Set<string>();
const fileSearchJobs = new Map<string, AbortController>();
const lineSearchJobs = new Map<string, AbortController>();

type FileSearchRequest = {
    rootPath: string;
    query: string;
    requestId: string;
};

const getFileSearchJobKey = (senderId: number, requestId: string): string => `${senderId}:${requestId}`;

/**
 * Runs a search for a window. A new request with the same id replaces the old one, a closed window stops it, and a
 * result that is not from the current request is never sent.
 */
function runSearchJob<TEvent>(
    event: Electron.IpcMainInvokeEvent,
    requestId: string,
    jobs: Map<string, AbortController>,
    channel: string,
    run: (signal: AbortSignal, send: (data: TEvent) => void) => Promise<void>,
    toError: (message: string) => TEvent,
): void {
    const jobKey = getFileSearchJobKey(event.sender.id, requestId);
    jobs.get(jobKey)?.abort();
    const controller = new AbortController();
    jobs.set(jobKey, controller);

    const isCurrentJob = (): boolean => jobs.get(jobKey) === controller;
    const send = (data: TEvent): void => {
        if (!event.sender.isDestroyed() && isCurrentJob()) {event.sender.send(channel, data);}
    };
    const onDestroyed = (): void => controller.abort();
    event.sender.once("destroyed", onDestroyed);

    void run(controller.signal, send)
        .catch((error: unknown) => {
            if (controller.signal.aborted || !isCurrentJob()) {return;}
            send(toError(error instanceof Error ? error.message : "The search failed"));
        })
        .finally(() => {
            event.sender.removeListener("destroyed", onDestroyed);
            if (isCurrentJob()) {jobs.delete(jobKey);}
        });
}

function cancelSearchJob(
    event: Electron.IpcMainInvokeEvent,
    requestId: unknown,
    jobs: Map<string, AbortController>,
): void {
    if (typeof requestId !== "string") {return;}
    const jobKey = getFileSearchJobKey(event.sender.id, requestId);
    jobs.get(jobKey)?.abort();
    jobs.delete(jobKey);
}

function normalizePath(input: string): string {
    return path.resolve(input);
}

const fileWriteLocks = new Map<string, Promise<void>>();

async function withFileWriteLock<T>(filePath: string, operation: () => Promise<T>): Promise<T> {
    const key = normalizePath(filePath);
    const previous = fileWriteLocks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
        release = resolve;
    });
    fileWriteLocks.set(key, current);
    await previous;
    try {
        return await operation();
    } finally {
        release();
        if (fileWriteLocks.get(key) === current) {fileWriteLocks.delete(key);}
    }
}

function expandAllowedRoots(): void {
    allowedFilesystemRoots.clear();
    allowedFilesystemRoots.add(app.getPath("userData"));
    const settings = dbManager().getAll<{ name: string; value: string }>("settings");
    const directoryRow = settings.find((row) => row.name === "directory");
    if (directoryRow?.value) {
        try {
            const parsed = JSON.parse(directoryRow.value);
            if (typeof parsed === "string" && parsed.trim()) {
                allowedFilesystemRoots.add(normalizePath(parsed));
            }
        } catch {
            // ignore malformed settings value; fallback to userData root only
        }
    }
    for (const root of explicitlyGrantedFilesystemRoots) {
        allowedFilesystemRoots.add(root);
    }
}

function isPathWithinRoot(candidatePath: string, rootPath: string): boolean {
    const normalizedCandidate = normalizePath(candidatePath);
    const normalizedRoot = normalizePath(rootPath);
    return normalizedCandidate === normalizedRoot || normalizedCandidate.startsWith(`${normalizedRoot}${path.sep}`);
}

function isPathUnderRoot(candidatePath: string): boolean {
    expandAllowedRoots();
    return [...allowedFilesystemRoots].some((root) => isPathWithinRoot(candidatePath, root));
}

function isPathUnderExplicitRoot(candidatePath: string): boolean {
    return [...explicitlyGrantedFilesystemRoots].some((root) => isPathWithinRoot(candidatePath, root));
}

async function isRealPathUnderRoot(candidatePath: string, roots: Iterable<string>): Promise<boolean> {
    const realCandidate = normalizePath(await fs.realpath(candidatePath));
    for (const root of roots) {
        let realRoot: string;
        try {
            realRoot = normalizePath(await fs.realpath(root));
        } catch {
            realRoot = normalizePath(root);
        }
        if (isPathWithinRoot(realCandidate, realRoot)) {return true;}
    }
    return false;
}

async function resolveExistingPath(inputPath: string): Promise<string> {
    let currentPath = normalizePath(inputPath);
    while (true) {
        try {
            return normalizePath(await fs.realpath(currentPath));
        } catch (error) {
            const code =
                error && typeof error === "object" && "code" in error && typeof error.code === "string"
                    ? error.code
                    : null;
            if (code !== "ENOENT") {throw error;}
            const parentPath = path.dirname(currentPath);
            if (parentPath === currentPath) {throw error;}
            currentPath = parentPath;
        }
    }
}

async function validateWritablePath(
    filePath: string,
): Promise<{ success: true } | { success: false; error: string; filePath: string }> {
    if (isPathUnderExplicitRoot(filePath)) {
        return { success: false, error: "Destination cannot be inside the selected vault", filePath };
    }

    try {
        const targetStats = await fs.lstat(filePath).catch(() => null);
        if (targetStats?.isSymbolicLink()) {
            return { success: false, error: "Symbolic links are not supported", filePath };
        }

        const realPath = await resolveExistingPath(filePath);
        const isCliEditorFile = isCliEditorFilePath(filePath);
        if (!(await isRealPathUnderRoot(realPath, allowedFilesystemRoots)) && !isCliEditorFile) {
            return { success: false, error: "Path is outside the allowed workspace", filePath: realPath };
        }
        if (await isRealPathUnderRoot(realPath, explicitlyGrantedFilesystemRoots)) {
            return { success: false, error: "Destination cannot be inside the selected vault", filePath };
        }
        return { success: true };
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : "Path cannot be accessed safely",
            filePath,
        };
    }
}

function getRevealLabel(): string {
    if (process.platform === "darwin") {return "Reveal in Finder";}
    if (process.platform === "win32") {return "Show in Explorer";}
    return "Open in File Manager";
}

function validatePaths(...inputPaths: Array<string>) {
    for (const inputPath of inputPaths) {
        const candidate = normalizePath(inputPath);
        if (!isPathUnderRoot(candidate) && !isCliEditorFilePath(candidate)) {
            return {
                success: false as const,
                error: "Path is outside the allowed workspace",
                filePath: candidate,
            };
        }
    }
    return { success: true as const };
}

export const notesIpcHandler = async () => {
    ipcMain.handle("notes:clipboard", async () => clipboard.readText());
    ipcMain.handle("notes:clipboardImage", async () => {
        try {
            const items = await clipboard.read();
            for (const item of items) {
                const imageType = item.types.find((type) => type.startsWith("image/"));
                if (!imageType) {continue;}

                const image = await item.getType(imageType);
                if (!("arrayBuffer" in image)) {continue;}

                const imageBuffer = Buffer.from(await image.arrayBuffer());
                return `data:${imageType};base64,${imageBuffer.toString("base64")}`;
            }
        } catch (error) {
            console.error("Failed to read image from clipboard:", error);
        }
        return null;
    });

    ipcMain.handle("context-menu:link", async (event, text: string, url: string, x?: number, y?: number) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) {return;}

        const menu = new Menu();
        menu.append(
            new MenuItem({
                label: "Copy text",
                click: () => {
                    clipboard.writeText(text);
                },
            }),
        );
        menu.append(
            new MenuItem({
                label: "Copy url",
                click: () => {
                    clipboard.writeText(url);
                },
            }),
        );
        menu.popup({ window: win, x, y });
    });

    ipcMain.handle("fs:chooseDirectory", async () => {
        const result = await dialog.showOpenDialog({
            properties: ["openDirectory", "createDirectory"],
            title: "Choose Notes Directory",
            message: "Select where to store your notes",
        });
        return result.canceled ? null : result.filePaths[0];
    });

    ipcMain.handle("fs:chooseObsidianVault", async () => {
        const result = await dialog.showOpenDialog({
            properties: ["openDirectory"],
            title: "Import Obsidian Vault",
            message: "Select the Obsidian vault to import",
        });
        const vaultPath = result.canceled ? null : result.filePaths[0];
        if (vaultPath) {explicitlyGrantedFilesystemRoots.add(normalizePath(vaultPath));}
        return vaultPath ?? null;
    });

    ipcMain.handle("fs:requestDirectoryAccess", async (_, dirPath: string): Promise<DirectoryAccessResult> => {
        const access = validatePaths(dirPath);
        if (!access.success) {
            return { granted: false, error: access.error };
        }

        try {
            await fs.readdir(dirPath);
            return { granted: true };
        } catch {
            // Selecting the folder again records explicit user intent and can restore macOS folder access.
        }

        const result = await dialog.showOpenDialog({
            defaultPath: dirPath,
            properties: ["openDirectory"],
            title: "Allow Writeme to access this folder",
            message: "Select the current workspace folder to grant access",
            buttonLabel: "Grant Access",
        });
        if (result.canceled || !result.filePaths[0]) {
            return { granted: false, error: "Folder access was not granted" };
        }
        if (normalizePath(result.filePaths[0]) !== normalizePath(dirPath)) {
            return { granted: false, error: `Select the current workspace folder: ${dirPath}` };
        }

        try {
            await fs.readdir(dirPath);
            return { granted: true };
        } catch (error) {
            const message = error instanceof Error ? error.message : "Folder access was not granted";
            if (process.platform === "darwin") {
                await shell.openExternal(
                    "x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders",
                );
                return {
                    granted: false,
                    error: `${message}. Enable Documents Folder access for Writeme in System Settings, then retry.`,
                };
            }
            return { granted: false, error: message };
        }
    });

    ipcMain.handle("fs:openFileOrDirectory", async () => {
        const result = await dialog.showOpenDialog({
            properties: ["openFile", "openDirectory"],
            filters: [
                { name: "All Supported", extensions: [...WORKSPACE_DOCUMENT_EXTENSIONS, "json"] },
                { name: "Markdown", extensions: ["md", "mdx"] },
                { name: "LaTeX", extensions: ["tex", "latex"] },
                { name: "JSON", extensions: ["json"] },
            ],
            title: "Open",
        });
        if (result.canceled || !result.filePaths[0]) {return null;}
        const selectedPath = result.filePaths[0];
        const stats = await fs.stat(selectedPath);
        return { path: selectedPath, isDirectory: stats.isDirectory() };
    });

    ipcMain.handle("fs:copyFile", async (_, sourcePath: string, targetPath: string) => {
        const access = validatePaths(sourcePath, targetPath, path.dirname(targetPath));
        if (!access.success) {return access;}

        try {
            const sourceStats = await fs.lstat(sourcePath);
            if (sourceStats.isSymbolicLink()) {
                return { success: false, error: "Symbolic links are not supported", filePath: sourcePath };
            }
            const realSourcePath = await fs.realpath(sourcePath);
            if (!(await isRealPathUnderRoot(realSourcePath, allowedFilesystemRoots))) {
                return {
                    success: false,
                    error: "Path is outside the allowed workspace",
                    filePath: realSourcePath,
                };
            }
            const targetSafety = await validateWritablePath(targetPath);
            if (!targetSafety.success) {return targetSafety;}
            await fs.mkdir(path.dirname(targetPath), { recursive: true });
            const finalTargetSafety = await validateWritablePath(targetPath);
            if (!finalTargetSafety.success) {return finalTargetSafety;}
            await fs.copyFile(sourcePath, targetPath);
            return { success: true, filePath: targetPath };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle("fs:createFile", async (_, filePath: string, content: string) =>
        withFileWriteLock(filePath, async () => {
            if (typeof content !== "string" || content.length > 50_000_000)
                {return { success: false, error: "Note content exceeds the supported size limit." };}
            const access = validatePaths(filePath, path.dirname(filePath));
            if (!access.success) {return access;}
            try {
                const safety = await validateWritablePath(filePath);
                if (!safety.success) {return safety;}
                await fs.mkdir(path.dirname(filePath), { recursive: true });
                const finalSafety = await validateWritablePath(filePath);
                if (!finalSafety.success) {return finalSafety;}
                FileWatcher.suppressNext(filePath);
                await fs.writeFile(filePath, content, { encoding: "utf8", flag: "wx" });
                try {
                    const stats = await fs.stat(filePath);
                    return { success: true, fileSize: stats.size, lastModified: stats.mtime };
                } catch {
                    return { success: true, fileSize: Buffer.byteLength(content, "utf8"), lastModified: new Date() };
                }
            } catch (error: unknown) {
                const exists =
                    typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST";
                return {
                    success: false,
                    exists,
                    error: error instanceof Error ? error.message : "Could not create comments note.",
                };
            }
        }),
    );

    ipcMain.handle("fs:writeFile", async (_, filePath: string, content: string) =>
        withFileWriteLock(filePath, async () => {
            const access = isCliEditorFilePath(filePath)
                ? validatePaths(filePath)
                : validatePaths(filePath, path.dirname(filePath));
            if (!access.success) {return access;}
            try {
                const pathSafety = await validateWritablePath(filePath);
                if (!pathSafety.success) {return pathSafety;}
                await fs.mkdir(path.dirname(filePath), { recursive: true });
                const finalPathSafety = await validateWritablePath(filePath);
                if (!finalPathSafety.success) {return finalPathSafety;}
                FileWatcher.suppressNext(filePath);
                await fs.writeFile(filePath, content, "utf8");
                try {
                    const stats = await fs.stat(filePath);
                    return { success: true, filePath, fileSize: stats.size, lastModified: stats.mtime };
                } catch {
                    return { success: true, filePath, fileSize: content.length, lastModified: new Date() };
                }
            } catch (error: unknown) {
                return { success: false, error: error instanceof Error ? error.message : "Filesystem write failed." };
            }
        }),
    );

    ipcMain.handle("fs:compareAndWriteFile", async (_, filePath: string, expectedContent: string, content: string) =>
        withFileWriteLock(filePath, async () => {
            if (
                typeof expectedContent !== "string" ||
                typeof content !== "string" ||
                expectedContent.length > 50_000_000 ||
                content.length > 50_000_000
            ) {
                return { success: false, error: "Note content exceeds the supported size limit." };
            }
            const access = isCliEditorFilePath(filePath)
                ? validatePaths(filePath)
                : validatePaths(filePath, path.dirname(filePath));
            if (!access.success) {return access;}
            try {
                const pathSafety = await validateWritablePath(filePath);
                if (!pathSafety.success) {return pathSafety;}
                const handle = await fs.open(filePath, "r+");
                try {
                    const initialStats = await handle.stat();
                    const currentContent = await handle.readFile("utf8");
                    const readStats = await handle.stat();
                    const currentPathStats = await fs.stat(filePath);
                    if (
                        currentContent !== expectedContent ||
                        initialStats.dev !== readStats.dev ||
                        initialStats.ino !== readStats.ino ||
                        initialStats.mtimeMs !== readStats.mtimeMs ||
                        initialStats.size !== readStats.size ||
                        readStats.dev !== currentPathStats.dev ||
                        readStats.ino !== currentPathStats.ino
                    ) {
                        return { success: false, stale: true, error: "Note content changed since review." };
                    }
                    const finalPathSafety = await validateWritablePath(filePath);
                    if (!finalPathSafety.success) {return finalPathSafety;}
                    const finalStats = await handle.stat();
                    const finalPathStats = await fs.stat(filePath);
                    if (
                        finalStats.dev !== readStats.dev ||
                        finalStats.ino !== readStats.ino ||
                        finalStats.mtimeMs !== readStats.mtimeMs ||
                        finalStats.size !== readStats.size ||
                        finalPathStats.dev !== readStats.dev ||
                        finalPathStats.ino !== readStats.ino
                    ) {
                        return { success: false, stale: true, error: "Note content changed since review." };
                    }
                    FileWatcher.suppressNext(filePath);
                    const buffer = Buffer.from(content, "utf8");
                    await handle.truncate(0);
                    let written = 0;
                    while (written < buffer.length) {
                        const result = await handle.write(buffer, written, buffer.length - written, written);
                        if (result.bytesWritten === 0) {throw new Error("Filesystem write made no progress.");}
                        written += result.bytesWritten;
                    }
                    await handle.sync();

                    const stats = await handle.stat();
                    const pathStats = await fs.stat(filePath);
                    if (pathStats.dev !== stats.dev || pathStats.ino !== stats.ino) {
                        return { success: false, stale: true, error: "Note was replaced during review." };
                    }
                    return { success: true, filePath, fileSize: stats.size, lastModified: stats.mtime };
                } finally {
                    await handle.close();
                }
            } catch (error: unknown) {
                if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
                    return { success: false, stale: true, error: "Note no longer exists." };
                }
                return {
                    success: false,
                    error: error instanceof Error ? error.message : "Filesystem write failed.",
                };
            }
        }),
    );

    ipcMain.handle("fs:writeImage", async (_, filePath: string, base64Data: string) => {
        const access = validatePaths(filePath, path.dirname(filePath));
        if (!access.success) {
            return access;
        }

        try {
            const pathSafety = await validateWritablePath(filePath);
            if (!pathSafety.success) {return pathSafety;}
            await fs.mkdir(path.dirname(filePath), { recursive: true });
            const finalPathSafety = await validateWritablePath(filePath);
            if (!finalPathSafety.success) {return finalPathSafety;}
            const base64Content = base64Data.split(",")[1];
            if (!base64Content) {
                throw new Error("Invalid base64 data");
            }
            await fs.writeFile(filePath, Buffer.from(base64Content, "base64"));
            return { success: true, filePath };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle("fs:readFile", async (_, filePath: string) => {
        const access = validatePaths(filePath);
        if (!access.success) {
            return access;
        }

        try {
            const content = await fs.readFile(filePath, "utf8");
            const stats = await fs.stat(filePath);
            return {
                success: true,
                content,
                fileSize: stats.size,
                lastModified: stats.mtime,
            };
        } catch (error: any) {
            return {
                success: false,
                error: error.message,
            };
        }
    });

    ipcMain.handle("fs:writeBinaryFile", async (_, filePath: string, data: Uint8Array) => {
        const pathAccess = validatePaths(filePath);
        if (!pathAccess.success) {return pathAccess;}
        if (!ArrayBuffer.isView(data) || Object.prototype.toString.call(data) !== "[object Uint8Array]") {
            return { success: false, error: "Invalid binary file data" };
        }
        try {
            const access = await validateWritablePath(filePath);
            if (!access.success) {return access;}
            await fs.mkdir(path.dirname(filePath), { recursive: true });
            const finalAccess = await validateWritablePath(filePath);
            if (!finalAccess.success) {return finalAccess;}
            await fs.writeFile(filePath, Buffer.from(data), { flag: "wx" });
            return { success: true };
        } catch (error) {
            return { success: false, error: error instanceof Error ? error.message : "Could not write binary file" };
        }
    });

    ipcMain.handle("fs:readBinaryFile", async (_, filePath: string) => {
        const access = validatePaths(filePath);
        if (!access.success) {
            return access;
        }

        try {
            const buffer = await fs.readFile(filePath);
            return { success: true, data: buffer };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    });

    /** Says whether a folder from the recent workspaces is still there. It answers for no other path. */
    ipcMain.handle("fs:recentWorkspaceExists", async (_, dirPath: unknown): Promise<boolean> => {
        if (typeof dirPath !== "string") {return false;}
        const row = dbManager().getAll<{ name: string; value: string }>("settings").find((item) => item.name === "recentWorkspaces");
        try {
            const recent: unknown = JSON.parse(row?.value ?? "[]");
            if (!Array.isArray(recent) || !recent.includes(dirPath)) {return false;}
            return (await fs.stat(dirPath)).isDirectory();
        } catch {
            return false;
        }
    });

    ipcMain.handle("fs:statFile", async (_, filePath: string) => {
        const access = validatePaths(filePath);
        if (!access.success) {
            return access;
        }

        try {
            const stats = await fs.stat(filePath);
            return {
                success: true,
                exists: true,
                fileSize: stats.size,
                lastModified: stats.mtime,
                created: stats.birthtime,
            };
        } catch (error: any) {
            if (error.code === "ENOENT") {
                return { success: true, exists: false };
            }
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle("fs:mkdir", async (_, dirPath: string) => {
        const access = validatePaths(dirPath);
        if (!access.success) {
            return access;
        }

        try {
            await fs.mkdir(dirPath, { recursive: true });
            return { success: true, path: dirPath };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle("fs:deleteFile", async (_, filePath: string) => {
        const access = validatePaths(filePath);
        if (!access.success) {
            return access;
        }

        try {
            await fs.rm(filePath, { recursive: true, force: true });
            return { success: true };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle("fs:moveFile", async (_, oldPath: string, newPath: string) => {
        const access = validatePaths(oldPath, newPath, path.dirname(newPath));
        if (!access.success) {
            return access;
        }

        try {
            await fs.mkdir(path.dirname(newPath), { recursive: true });
            await fs.rename(oldPath, newPath);
            return { success: true, newPath };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle("fs:searchFiles:start", (event, request: FileSearchRequest): FileSearchStartResult => {
        if (
            !request ||
            typeof request.rootPath !== "string" ||
            typeof request.query !== "string" ||
            typeof request.requestId !== "string" ||
            request.requestId.trim() === ""
        ) {
            return { success: false, error: "Invalid file search request" };
        }

        const access = validatePaths(request.rootPath);
        if (!access.success) {
            return { success: false, error: access.error };
        }

        runSearchJob<FileSearchEvent>(
            event,
            request.requestId,
            fileSearchJobs,
            "fs:file-search",
            async (signal, send) => {
                const { cancelled, truncated } = await searchWorkspaceFiles({
                    onBatch: (entries) => send({ requestId: request.requestId, type: "batch", entries }),
                    query: request.query,
                    rootPath: request.rootPath,
                    signal,
                });
                if (!cancelled && !signal.aborted) {send({ requestId: request.requestId, type: "complete", truncated });}
            },
            (error) => ({ requestId: request.requestId, type: "error", error }),
        );

        return { success: true };
    });

    ipcMain.handle("fs:searchFiles:cancel", (event, requestId: string): { success: true } => {
        cancelSearchJob(event, requestId, fileSearchJobs);
        return { success: true };
    });

    ipcMain.handle("fs:searchLines:start", (event, request: LineSearchRequest): FileSearchStartResult => {
        const options = request?.options;
        if (
            !request ||
            typeof request.rootPath !== "string" ||
            typeof request.query !== "string" ||
            typeof request.requestId !== "string" ||
            request.requestId.trim() === "" ||
            !options ||
            typeof options.caseSensitive !== "boolean" ||
            typeof options.wholeWord !== "boolean" ||
            typeof options.regex !== "boolean"
        ) {
            return { success: false, error: "Invalid text search request" };
        }

        const access = validatePaths(request.rootPath);
        if (!access.success) {
            return { success: false, error: access.error };
        }

        runSearchJob<LineSearchEvent>(
            event,
            request.requestId,
            lineSearchJobs,
            "fs:line-search",
            async (signal, send) => {
                const { cancelled, truncated, error } = await searchWorkspaceLines({
                    onBatch: (files) => send({ requestId: request.requestId, type: "batch", files }),
                    options: { caseSensitive: options.caseSensitive, wholeWord: options.wholeWord, regex: options.regex },
                    query: request.query,
                    rootPath: request.rootPath,
                    signal,
                });
                if (error) {send({ requestId: request.requestId, type: "error", error });}
                else if (!cancelled && !signal.aborted) {send({ requestId: request.requestId, type: "complete", truncated });}
            },
            (error) => ({ requestId: request.requestId, type: "error", error }),
        );

        return { success: true };
    });

    ipcMain.handle("fs:searchLines:cancel", (event, requestId: string): { success: true } => {
        cancelSearchJob(event, requestId, lineSearchJobs);
        return { success: true };
    });

    ipcMain.handle(
        "fs:readDirRecursive",
        async (
            _event,
            dirPath: string,
            maxDepth = DEFAULT_RECURSIVE_DIRECTORY_DEPTH,
            includeAllFiles = false,
            includeStats = false,
        ) => {
            const access = validatePaths(dirPath);
            if (!access.success) {
                return access;
            }

            const depthLimit =
                Number.isInteger(maxDepth) && maxDepth >= 0 ? maxDepth : DEFAULT_RECURSIVE_DIRECTORY_DEPTH;
            type FileEntry = { name: string; path: string; relativePath: string };
            const results: Array<FileEntry> = [];
            const walk = async (currentDir: string, depth: number) => {
                if (depth > depthLimit) {return;}
                let entries: Array<Dirent>;
                try {
                    entries = await fs.readdir(currentDir, { withFileTypes: true });
                } catch {
                    return;
                }
                for (const entry of entries) {
                    if (entry.name.startsWith(".") || entry.isSymbolicLink()) {continue;}
                    const fullPath = path.join(currentDir, entry.name);
                    if (entry.isDirectory()) {
                        if (["node_modules", ".git", "dist", "build", ".next", ".vite"].includes(entry.name)) {continue;}
                        await walk(fullPath, depth + 1);
                    } else if (includeAllFiles || isWorkspaceDocumentFile(entry.name)) {
                        results.push({
                            name: entry.name,
                            path: fullPath,
                            relativePath: path.relative(dirPath, fullPath),
                        });
                    }
                }
            };
            try {
                const rootStats = await fs.lstat(dirPath);
                if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) {
                    return { success: false, files: [], error: "Selected path is not a directory" };
                }
                await walk(dirPath, 0);
                if (!includeStats) {return { success: true, files: results };}
                // lets the app skip reading the files that did not change since it last read them
                const files = await mapConcurrent(results, STAT_CONCURRENCY, async (entry) => {
                    const stats = await fs.stat(entry.path).catch(() => null);
                    return stats ? { ...entry, lastModified: stats.mtime, fileSize: stats.size } : entry;
                });
                return { success: true, files };
            } catch (error: unknown) {
                return {
                    success: false,
                    files: [],
                    error: error instanceof Error ? error.message : "Failed to read directory",
                };
            }
        },
    );

    ipcMain.handle("fs:readDir", async (_, dirPath: string) => {
        const access = validatePaths(dirPath);
        if (!access.success) {
            return access;
        }
        try {
            const entries = (await fs.readdir(dirPath, { withFileTypes: true })).slice(0, 200);
            const nodes: Array<TreeNode> = entries
                .filter((entry) => !entry.name.startsWith("."))
                .map((entry): TreeNode => {
                    const fullPath = path.join(dirPath, entry.name);
                    const isDirectory = entry.isDirectory();
                    const ext = isDirectory ? undefined : path.extname(entry.name).toLowerCase();
                    return {
                        extension: ext,
                        path: fullPath,
                        name: entry.name,
                        type: isDirectory ? "directory" : "file",
                        children: isDirectory ? undefined : undefined,
                    };
                })
                .sort((a, b) => {
                    if (a.type !== b.type) {
                        return a.type === "directory" ? -1 : 1;
                    }
                    return a.name.localeCompare(b.name);
                });
            return { entries: nodes };
        } catch (error) {
            const message = error instanceof Error ? error.message : "Failed to read directory";
            const errorCode =
                error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : undefined;
            return { entries: [], error: message, errorCode };
        }
    });

    ipcMain.handle("context-menu:explorer", async (event, filePath: string, isDirectory: boolean) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) {return;}

        const revealLabel = getRevealLabel();

        const menu = new Menu();
        menu.append(
            new MenuItem({
                label: "New file",
                click: () => {
                    win.webContents.send("context-menu:action", {
                        action: "new-file",
                        filePath,
                        isDirectory,
                    });
                },
            }),
        );
        menu.append(
            new MenuItem({
                label: "New folder",
                click: () => {
                    win.webContents.send("context-menu:action", {
                        action: "new-folder",
                        filePath,
                        isDirectory,
                    });
                },
            }),
        );
        menu.append(new MenuItem({ type: "separator" }));
        menu.append(
            new MenuItem({
                label: "Copy path",
                click: () => {
                    clipboard.writeText(filePath);
                },
            }),
        );
        menu.append(
            new MenuItem({
                label: "Copy relative path",
                click: () => {
                    win.webContents.send("context-menu:action", {
                        action: "copy-relative-path",
                        filePath,
                        isDirectory,
                    });
                },
            }),
        );
        menu.append(new MenuItem({ type: "separator" }));
        menu.append(
            new MenuItem({
                label: "Rename",
                click: () => {
                    win.webContents.send("context-menu:action", {
                        action: "rename",
                        filePath,
                    });
                },
            }),
        );
        menu.append(new MenuItem({ type: "separator" }));
        menu.append(
            new MenuItem({
                label: revealLabel,
                click: () => {
                    shell.showItemInFolder(filePath);
                },
            }),
        );
        menu.append(new MenuItem({ type: "separator" }));
        menu.append(
            new MenuItem({
                label: "Delete",
                click: () => {
                    win.webContents.send("context-menu:action", {
                        action: "delete",
                        filePath,
                    });
                },
            }),
        );
        menu.popup({ window: win });
    });
};
