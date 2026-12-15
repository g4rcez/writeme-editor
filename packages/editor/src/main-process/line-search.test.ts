import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_LINE_SEARCH_OPTIONS, LINE_SEARCH_RESULT_LIMIT, MAX_MATCHED_LINES_PER_NOTE } from "../lib/line-search";
import type { LineSearchFile } from "../types/tree";
import { MAX_SEARCHED_FILE_BYTES, searchWorkspaceLines } from "./line-search";

const directories: Array<string> = [];
afterEach(async () => {
    await Promise.all(directories.splice(0).map((directory) => rm(directory, { force: true, recursive: true })));
});

async function workspace(files: Record<string, string>): Promise<string> {
    const root = await mkdtemp(path.join(os.tmpdir(), "writeme-line-search-"));
    directories.push(root);
    for (const [name, content] of Object.entries(files)) {
        await mkdir(path.dirname(path.join(root, name)), { recursive: true });
        await writeFile(path.join(root, name), content, "utf8");
    }
    return root;
}

async function search(root: string, query: string, options = {}, signal = new AbortController().signal) {
    const files: Array<LineSearchFile> = [];
    const summary = await searchWorkspaceLines({
        rootPath: root,
        query,
        options: { ...DEFAULT_LINE_SEARCH_OPTIONS, ...options },
        signal,
        onBatch: (batch) => {
            files.push(...batch);
        },
    });
    return { files, summary };
}

describe("searchWorkspaceLines", () => {
    it("sends back the matching lines of Markdown and LaTeX files, and nothing else", async () => {
        const root = await workspace({
            "a.md": "# Title\nthe needle is here\nnothing",
            "docs/b.tex": "\\section{x}\nneedle again",
            "docs/c.txt": "needle in a text file",
            "d.md": "no match",
        });

        const { files, summary } = await search(root, "needle");

        expect(summary).toEqual({ cancelled: false, truncated: false });
        const byPath = Object.fromEntries(files.map((file) => [file.relativePath, file.matches]));
        expect(Object.keys(byPath).sort()).toEqual(["a.md", "docs/b.tex"]);
        expect(byPath["a.md"]).toEqual([
            { line: 2, text: "the needle is here", ranges: [[4, 10]], index: 0, offset: 0 },
        ]);
        expect(files[0]?.path.startsWith(root)).toBe(true);
    });

    it("never sends a whole file: a match on a long line is cut", async () => {
        const root = await workspace({ "long.md": `${"x ".repeat(100)}needle${" y".repeat(300)}` });

        const { files } = await search(root, "needle");

        expect(files[0]?.matches[0]?.text.length).toBeLessThanOrEqual(240);
    });

    it("skips ignored folders, dotfiles and the folders of tools", async () => {
        const root = await workspace({
            ".gitignore": "private/\n",
            "private/secret.md": "needle",
            "node_modules/pkg/readme.md": "needle",
            ".hidden/note.md": "needle",
            "public/note.md": "needle",
        });

        const { files } = await search(root, "needle");

        expect(files.map((file) => file.relativePath)).toEqual(["public/note.md"]);
    });

    it("does not follow a symbolic link out of the workspace", async () => {
        const outside = await workspace({ "outside.md": "needle" });
        const root = await workspace({ "inside.md": "needle" });
        await symlink(outside, path.join(root, "link"));
        await symlink(path.join(outside, "outside.md"), path.join(root, "linked.md"));

        const { files } = await search(root, "needle");

        expect(files.map((file) => file.relativePath)).toEqual(["inside.md"]);
    });

    it("skips binary files and files that are too big", async () => {
        const root = await workspace({
            "binary.md": "needle\0binary",
            "big.md": `needle${"a".repeat(MAX_SEARCHED_FILE_BYTES)}`,
            "ok.md": "needle",
        });

        const { files } = await search(root, "needle");

        expect(files.map((file) => file.relativePath)).toEqual(["ok.md"]);
    });

    it("applies case, whole word and regular expression options", async () => {
        const root = await workspace({ "a.md": "Cat cat concat\nc4t" });

        expect((await search(root, "cat", { caseSensitive: true })).files[0]?.matches[0]?.ranges).toEqual([
            [4, 7],
            [11, 14],
        ]);
        expect((await search(root, "cat", { wholeWord: true })).files[0]?.matches[0]?.ranges).toEqual([
            [0, 3],
            [4, 7],
        ]);
        expect((await search(root, String.raw`c\dt`, { regex: true })).files[0]?.matches[0]?.line).toBe(2);
    });

    it("reports an invalid expression instead of finding nothing", async () => {
        const root = await workspace({ "a.md": "needle" });

        const { files, summary } = await search(root, "(", { regex: true });

        expect(files).toEqual([]);
        expect(summary.error).toMatch(/^Invalid regular expression/u);
    });

    it("does nothing for an empty query", async () => {
        const root = await workspace({ "a.md": "needle" });

        expect((await search(root, "")).files).toEqual([]);
    });

    it("keeps at most the lines a note can give, and marks that there are more", async () => {
        const root = await workspace({ "many.md": Array.from({ length: 300 }, () => "needle").join("\n") });

        const { files } = await search(root, "needle");

        expect(files[0]?.matches).toHaveLength(MAX_MATCHED_LINES_PER_NOTE);
        expect(files[0]?.more).toBe(true);
    });

    it("stops at the limit of lines for a whole search", async () => {
        const note = Array.from({ length: 60 }, () => "needle").join("\n");
        const root = await workspace(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`n${i}.md`, note])));

        const { files, summary } = await search(root, "needle");

        expect(summary.truncated).toBe(true);
        const lines = files.reduce((sum, file) => sum + file.matches.length, 0);
        expect(lines).toBeGreaterThanOrEqual(LINE_SEARCH_RESULT_LIMIT);
        expect(lines).toBeLessThan(LINE_SEARCH_RESULT_LIMIT + 60 * 8);
    });

    it("stops when it is cancelled, and sends nothing after", async () => {
        const root = await workspace(Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`n${i}.md`, "needle"])));
        const controller = new AbortController();
        const files: Array<LineSearchFile> = [];

        const summary = await searchWorkspaceLines({
            rootPath: root,
            query: "needle",
            options: DEFAULT_LINE_SEARCH_OPTIONS,
            signal: controller.signal,
            onBatch: (batch) => {
                files.push(...batch);
                controller.abort();
            },
        });
        const seen = files.length;
        await new Promise((resolve) => setTimeout(resolve, 20));

        expect(summary.cancelled).toBe(true);
        expect(files).toHaveLength(seen);
        expect(seen).toBeLessThan(60);
    });

    it("stops with what it has when the time budget is spent", async () => {
        const root = await workspace({ "a/one.md": "needle", "b/two.md": "needle", "c/three.md": "needle" });
        let clock = 0;
        const files: Array<LineSearchFile> = [];

        const summary = await searchWorkspaceLines({
            rootPath: root,
            query: "needle",
            options: DEFAULT_LINE_SEARCH_OPTIONS,
            signal: new AbortController().signal,
            onBatch: (batch) => {
                files.push(...batch);
            },
            now: () => (clock += 10_000),
        });

        expect(summary.truncated).toBe(true);
    });

    it("fails when the folder cannot be read", async () => {
        await expect(search(path.join(os.tmpdir(), "writeme-does-not-exist-xyz"), "needle")).rejects.toThrow();
    });
});

describe("searchWorkspaceLines on a large folder", () => {
    it("shows the first results quickly on 5,000 notes, and sends only the lines that match", async () => {
        const root = await mkdtemp(path.join(os.tmpdir(), "writeme-line-search-large-"));
        directories.push(root);
        const folders = 50;
        for (let folder = 0; folder < folders; folder++) {await mkdir(path.join(root, `folder-${folder}`));}
        const filler = Array.from({ length: 40 }, (_, line) => `Paragraph ${line} of a note about harbours and tides.`).join("\n");
        for (let offset = 0; offset < 5000; offset += 100) {
            await Promise.all(
                Array.from({ length: 100 }, (_, index) => {
                    const id = offset + index;
                    const marker = id % 500 === 0 ? "\nThe rare needle line" : "";
                    return writeFile(path.join(root, `folder-${id % folders}`, `note-${id}.md`), `# Note ${id}\n${filler}${marker}`);
                }),
            );
        }

        const startedAt = performance.now();
        let firstBatchMs = -1;
        let sent = 0;
        const summary = await searchWorkspaceLines({
            rootPath: root,
            query: "needle",
            options: DEFAULT_LINE_SEARCH_OPTIONS,
            signal: new AbortController().signal,
            onBatch: (files) => {
                if (firstBatchMs < 0) {firstBatchMs = performance.now() - startedAt;}
                sent += files.reduce((sum, file) => sum + file.matches.length, 0);
            },
        });
        const totalMs = performance.now() - startedAt;
        process.stdout.write(`Text search benchmark: 5000 notes, first batch ${firstBatchMs.toFixed(0)} ms, total ${totalMs.toFixed(0)} ms\n`);

        expect(summary).toEqual({ cancelled: false, truncated: false });
        expect(sent).toBe(10);
        // The bound is the goal of 200 ms with room for a slow machine.
        expect(firstBatchMs).toBeLessThan(1000);
    }, 60_000);
});
