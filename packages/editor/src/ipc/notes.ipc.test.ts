import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const runtime = vi.hoisted(() => ({
    userData: "",
    workspace: "",
    dialogResult: { canceled: true, filePaths: [] as Array<string> },
}));
const handlers = vi.hoisted(() => new Map<string, (...args: Array<any>) => unknown>());

vi.mock("electron", () => {
    class MockMenu {
        append() {}
        popup() {}
    }
    class MockMenuItem {
        constructor(public readonly options: unknown) {}
    }
    return {
        BrowserWindow: { fromWebContents: vi.fn() },
        Menu: MockMenu,
        MenuItem: MockMenuItem,
        app: { getPath: () => runtime.userData },
        clipboard: { readText: vi.fn(), read: vi.fn(), writeText: vi.fn() },
        dialog: { showOpenDialog: vi.fn(async () => runtime.dialogResult) },
        ipcMain: {
            handle: vi.fn((channel: string, handler: (...args: Array<any>) => unknown) => {
                handlers.set(channel, handler);
            }),
        },
        shell: { openExternal: vi.fn() },
    };
});

vi.mock("../main-process/database", () => ({
    dbManager: () => ({
        getAll: () => [{ name: "directory", value: JSON.stringify(runtime.workspace) }],
    }),
}));
vi.mock("../main-process/file-search", () => ({ searchWorkspaceFiles: vi.fn() }));
vi.mock("../main-process/line-search", () => ({ searchWorkspaceLines: vi.fn() }));
vi.mock("../main-process/file-watcher", () => ({ FileWatcher: { suppressNext: vi.fn() } }));

import { createWorkspaceCompletionFileCache } from "../app/extensions/workspace-completion-files";
import { searchWorkspaceLines } from "../main-process/line-search";
import { notesIpcHandler } from "./notes.ipc";

const invoke = async (channel: string, ...args: Array<unknown>) => {
    const handler = handlers.get(channel);
    if (!handler) {throw new Error(`Missing IPC handler: ${channel}`);}
    return handler({}, ...args);
};

let root: string;
let vault: string;
let workspace: string;
let outside: string;

beforeEach(async () => {
    handlers.clear();
    root = await mkdtemp(path.join(tmpdir(), "writeme-ipc-"));
    vault = path.join(root, "vault");
    workspace = path.join(root, "workspace");
    outside = path.join(root, "outside");
    await Promise.all([mkdir(path.join(vault, "Projects"), { recursive: true }), mkdir(workspace), mkdir(outside)]);
    runtime.userData = path.join(root, "user-data");
    runtime.workspace = workspace;
    runtime.dialogResult = { canceled: false, filePaths: [vault] };
    await notesIpcHandler();
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true });
});

describe("Obsidian filesystem IPC", () => {
    it("creates a comments file exclusively and preserves the winner of simultaneous creation", async () => {
        const filename = path.join(workspace, "plans", "comments_advisor.md");
        const results = await Promise.all([
            invoke("fs:createFile", filename, "First"),
            invoke("fs:createFile", filename, "Second"),
        ]);
        expect(results.filter((result) => (result as { success: boolean }).success)).toHaveLength(1);
        expect(results).toContainEqual(expect.objectContaining({ success: false, exists: true }));
        const winner = (results[0] as { success: boolean }).success ? "First" : "Second";
        await expect(readFile(filename, "utf8")).resolves.toBe(winner);
    });
    it("loads a large autocomplete workspace from disk and reuses the scan", async () => {
        const paths: Array<string> = [];
        for (let folder = 0; folder < 40; folder++) {
            const directory = path.join(workspace, "documents", `folder-${folder}`);
            await mkdir(directory, { recursive: true });
            for (let file = 0; file < 125; file++) {paths.push(path.join(directory, `document-${file}.md`));}
        }
        for (let offset = 0; offset < paths.length; offset += 100)
            {await Promise.all(paths.slice(offset, offset + 100).map((file) => writeFile(file, "# Document")));}
        const cache = createWorkspaceCompletionFileCache();
        const api = {
            readDirRecursive: vi.fn(
                async (directory: string, depth: number, allFiles: boolean) =>
                    (await invoke("fs:readDirRecursive", directory, depth, allFiles)) as Awaited<
                        ReturnType<typeof window.electronAPI.fs.readDirRecursive>
                    >,
            ),
        };
        try {
            const start = performance.now();
            const files = await cache.load(workspace, api);
            const coldMs = performance.now() - start;
            const warmStart = performance.now();
            expect(await cache.load(workspace, api)).toBe(files);
            const warmMs = performance.now() - warmStart;
            expect(files).toHaveLength(5000);
            expect(api.readDirRecursive).toHaveBeenCalledTimes(1);
            expect(coldMs).toBeLessThan(2000);
            expect(warmMs).toBeLessThan(100);
            process.stdout.write(
                `Autocomplete filesystem benchmark: ${files.length} files, cold ${coldMs.toFixed(1)} ms, warm ${warmMs.toFixed(1)} ms\n`,
            );
        } finally {
            cache.clear();
        }
    }, 30_000);
    it("grants the selected vault and scans notes and assets recursively", async () => {
        await writeFile(path.join(vault, "Projects", "Idea.md"), "# Idea");
        await writeFile(path.join(vault, "Projects", "diagram.png"), "asset");
        await mkdir(path.join(vault, ".obsidian"));
        await writeFile(path.join(vault, ".obsidian", "app.json"), "{}");

        expect(await invoke("fs:chooseObsidianVault")).toBe(vault);
        const result = (await invoke("fs:readDirRecursive", vault, 32, true)) as {
            success: boolean;
            files: Array<{ relativePath: string }>;
        };

        expect(result.success).toBe(true);
        expect(result.files.map((file) => file.relativePath).sort()).toEqual([
            path.join("Projects", "Idea.md"),
            path.join("Projects", "diagram.png"),
        ]);
    });

    it("rejects traversal outside the selected or workspace roots", async () => {
        expect(await invoke("fs:chooseObsidianVault")).toBe(vault);

        const outsideScan = await invoke("fs:readDirRecursive", path.join(vault, "..", "outside"), 32, true);
        expect(outsideScan).toMatchObject({ success: false, error: "Path is outside the allowed workspace" });

        await writeFile(path.join(vault, "source.bin"), "source");
        const rejectedCopy = await invoke(
            "fs:copyFile",
            path.join(vault, "source.bin"),
            path.join(outside, "escape.bin"),
        );
        expect(rejectedCopy).toMatchObject({ success: false, error: "Path is outside the allowed workspace" });

        const rejectedVaultCopy = await invoke(
            "fs:copyFile",
            path.join(vault, "source.bin"),
            path.join(vault, "imported", "source.bin"),
        );
        expect(rejectedVaultCopy).toMatchObject({
            success: false,
            error: "Destination cannot be inside the selected vault",
        });
    });

    it("copies a selected-vault file only into the configured workspace", async () => {
        await invoke("fs:chooseObsidianVault");
        const source = path.join(vault, "Projects", "Idea.md");
        const target = path.join(workspace, "Projects", "Idea.md");
        await writeFile(source, "# Idea");

        const copied = await invoke("fs:copyFile", source, target);

        expect(copied).toMatchObject({ success: true, filePath: target });
        await expect(readFile(target, "utf8")).resolves.toBe("# Idea");
    });

    it("writes PDF bytes inside the workspace without overwriting an existing document", async () => {
        const target = path.join(workspace, "attachments", "book", "document.pdf");
        const data = new TextEncoder().encode("%PDF-1.4\n");
        await expect(invoke("fs:writeBinaryFile", target, data)).resolves.toEqual({ success: true });
        expect(await readFile(target)).toEqual(Buffer.from(data));
        await expect(invoke("fs:writeBinaryFile", target, new Uint8Array([0]))).resolves.toMatchObject({ success: false });
        expect(await readFile(target)).toEqual(Buffer.from(data));
        await expect(invoke("fs:writeBinaryFile", path.join(outside, "escape.pdf"), data)).resolves.toMatchObject({ success: false });
    });

    it("rejects symlink traversal for vault sources and workspace destinations", async () => {
        await invoke("fs:chooseObsidianVault");
        const outsideSourceDirectory = path.join(outside, "source");
        const outsideDestinationDirectory = path.join(outside, "destination");
        await mkdir(outsideSourceDirectory);
        await mkdir(outsideDestinationDirectory);
        await writeFile(path.join(outsideSourceDirectory, "source.md"), "# Outside");
        await symlink(outsideSourceDirectory, path.join(vault, "linked-source"), "dir");
        await symlink(outsideDestinationDirectory, path.join(workspace, "linked-destination"), "dir");

        const rejectedSource = await invoke(
            "fs:copyFile",
            path.join(vault, "linked-source", "source.md"),
            path.join(workspace, "source.md"),
        );
        expect(rejectedSource).toMatchObject({ success: false, error: "Path is outside the allowed workspace" });

        const rejectedDestination = await invoke(
            "fs:writeFile",
            path.join(workspace, "linked-destination", "escaped.md"),
            "must not write outside",
        );
        expect(rejectedDestination).toMatchObject({
            success: false,
            error: "Path is outside the allowed workspace",
        });
        await expect(readFile(path.join(outsideDestinationDirectory, "escaped.md"), "utf8")).rejects.toThrow();
    });

    it("writes only when the reviewed file content is unchanged", async () => {
        const filePath = path.join(workspace, "proposal.md");
        await writeFile(filePath, "# Current");

        const stale = await invoke("fs:compareAndWriteFile", filePath, "# Older", "# Rejected");
        expect(stale).toMatchObject({ success: false, stale: true });
        await expect(readFile(filePath, "utf8")).resolves.toBe("# Current");

        const applied = await invoke("fs:compareAndWriteFile", filePath, "# Current", "# Approved");
        expect(applied).toMatchObject({ success: true, filePath });
        await expect(readFile(filePath, "utf8")).resolves.toBe("# Approved");
    });
});

describe("text search IPC", () => {
    const sender = () => {
        const listeners = new Map<string, () => void>();
        return {
            id: 7,
            send: vi.fn(),
            isDestroyed: () => false,
            once: vi.fn((name: string, listener: () => void) => listeners.set(name, listener)),
            removeListener: vi.fn(),
            destroy: () => listeners.get("destroyed")?.(),
        };
    };
    const start = (webContents: ReturnType<typeof sender>, request: unknown) =>
        handlers.get("fs:searchLines:start")!({ sender: webContents }, request) as { success: boolean; error?: string };
    const request = (rootPath: string, extra: Record<string, unknown> = {}) => ({
        rootPath,
        query: "needle",
        requestId: "r1",
        options: { caseSensitive: false, wholeWord: false, regex: false },
        ...extra,
    });

    beforeEach(() => {
        vi.mocked(searchWorkspaceLines).mockReset();
    });

    it("refuses a folder outside the allowed folders without searching it", () => {
        const result = start(sender(), request(outside));

        expect(result.success).toBe(false);
        expect(searchWorkspaceLines).not.toHaveBeenCalled();
    });

    it("refuses a request that is not well formed", () => {
        for (const bad of [null, request(workspace, { query: 5 }), request(workspace, { requestId: " " }), request(workspace, { options: { regex: true } })]) {
            expect(start(sender(), bad)).toEqual({ success: false, error: "Invalid text search request" });
        }
        expect(searchWorkspaceLines).not.toHaveBeenCalled();
    });

    it("sends the batches and the end of a search of the workspace", async () => {
        const webContents = sender();
        vi.mocked(searchWorkspaceLines).mockImplementation(async ({ onBatch }) => {
            await onBatch([{ path: path.join(workspace, "a.md"), relativePath: "a.md", matches: [], more: false }]);
            return { cancelled: false, truncated: true };
        });

        expect(start(webContents, request(workspace))).toEqual({ success: true });
        await vi.waitFor(() => expect(webContents.send).toHaveBeenCalledTimes(2));

        expect(webContents.send).toHaveBeenNthCalledWith(1, "fs:line-search", expect.objectContaining({ type: "batch", requestId: "r1" }));
        expect(webContents.send).toHaveBeenNthCalledWith(2, "fs:line-search", { requestId: "r1", type: "complete", truncated: true });
    });

    it("sends an invalid expression as an error, not as an empty result", async () => {
        const webContents = sender();
        vi.mocked(searchWorkspaceLines).mockResolvedValue({ cancelled: false, truncated: false, error: "Invalid regular expression: x" });

        start(webContents, request(workspace));
        await vi.waitFor(() => expect(webContents.send).toHaveBeenCalled());

        expect(webContents.send).toHaveBeenCalledWith("fs:line-search", { requestId: "r1", type: "error", error: "Invalid regular expression: x" });
    });

    it("aborts the earlier search of a request id, and on cancel, and when the window closes", async () => {
        const signals: Array<AbortSignal> = [];
        vi.mocked(searchWorkspaceLines).mockImplementation(({ signal }) => {
            signals.push(signal);
            return new Promise(() => undefined);
        });
        const webContents = sender();

        start(webContents, request(workspace));
        start(webContents, request(workspace));
        expect(signals[0]!.aborted).toBe(true);
        expect(signals[1]!.aborted).toBe(false);

        handlers.get("fs:searchLines:cancel")!({ sender: webContents }, "r1");
        expect(signals[1]!.aborted).toBe(true);

        start(webContents, request(workspace, { requestId: "r2" }));
        webContents.destroy();
        expect(signals[2]!.aborted).toBe(true);
    });

    it("does not send what a replaced search finds", async () => {
        const webContents = sender();
        let finishFirst: () => void = () => undefined;
        vi.mocked(searchWorkspaceLines)
            .mockImplementationOnce(({ onBatch }) => new Promise((resolve) => {
                finishFirst = () => {
                    void onBatch([{ path: "old", relativePath: "old", matches: [], more: false }]);
                    resolve({ cancelled: false, truncated: false });
                };
            }))
            .mockResolvedValueOnce({ cancelled: false, truncated: false });

        start(webContents, request(workspace));
        start(webContents, request(workspace));
        await vi.waitFor(() => expect(webContents.send).toHaveBeenCalledTimes(1));
        finishFirst();
        await new Promise((resolve) => setTimeout(resolve, 10));

        expect(webContents.send).toHaveBeenCalledTimes(1);
    });
});
