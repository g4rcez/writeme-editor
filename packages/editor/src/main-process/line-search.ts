import { open } from "node:fs/promises";
import {
    compileLineMatcher,
    LINE_SEARCH_RESULT_LIMIT,
    LINE_SEARCH_TIME_BUDGET_MS,
    type LineSearchOptions,
    searchTextLines,
} from "../lib/line-search";
import type { LineSearchFile } from "../types/tree";
import { isWorkspaceDocumentFile } from "../types/workspace-files";
import { walkWorkspace } from "./file-search";

type LineSearchParams = {
    rootPath: string;
    query: string;
    options: LineSearchOptions;
    signal: AbortSignal;
    onBatch: (files: Array<LineSearchFile>) => void | Promise<void>;
    now?: () => number;
};

export type LineSearchSummary = { cancelled: boolean; truncated: boolean; error?: string };

/** Files larger than this are not read: they are not notes. */
export const MAX_SEARCHED_FILE_BYTES = 4 * 1024 * 1024;
const BATCH_INTERVAL_MS = 32;
const BATCH_FILES = 16;
const READ_CONCURRENCY = 8;

const yieldToEventLoop = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Reads a text file up to the size limit. Returns null for a file that is too big, or that has binary content. */
async function readSearchableFile(filePath: string): Promise<string | null> {
    const handle = await open(filePath, "r");
    try {
        const { size } = await handle.stat();
        if (size > MAX_SEARCHED_FILE_BYTES) {return null;}
        const content = await handle.readFile("utf8");
        return content.includes("\0") ? null : content;
    } finally {
        await handle.close();
    }
}

/**
 * Searches the lines of the Markdown and LaTeX files of a folder, and sends back only the lines that match. The
 * window never receives a whole file. It stops at `LINE_SEARCH_RESULT_LIMIT` lines or the time budget, and as soon as
 * `signal` aborts.
 */
export async function searchWorkspaceLines({
    onBatch,
    options,
    query,
    rootPath,
    signal,
    now = Date.now,
}: LineSearchParams): Promise<LineSearchSummary> {
    const matcher = compileLineMatcher(query, options);
    if (!matcher.ok) {return { cancelled: false, truncated: false, error: matcher.error };}
    if (matcher.empty || signal.aborted) {return { cancelled: signal.aborted, truncated: false };}

    const startedAt = now();
    const batch: Array<LineSearchFile> = [];
    let lastBatchAt = 0;
    let lines = 0;
    let truncated = false;
    let pending: Array<{ relativePath: string; absolutePath: string }> = [];

    const flush = async (force: boolean): Promise<void> => {
        if (batch.length === 0) {return;}
        if (!force && batch.length < BATCH_FILES && now() - lastBatchAt < BATCH_INTERVAL_MS) {return;}
        const files = batch.splice(0, batch.length);
        if (signal.aborted) {return;}
        await onBatch(files);
        lastBatchAt = now();
        await yieldToEventLoop();
    };

    const searchPending = async (): Promise<void> => {
        const group = pending;
        pending = [];
        const contents = await Promise.all(
            group.map((file) => readSearchableFile(file.absolutePath).catch(() => null)),
        );
        for (const [index, file] of group.entries()) {
            const content = contents[index];
            if (content === null || content === undefined) {continue;}
            const { matches, more } = searchTextLines(content, matcher);
            if (matches.length === 0) {continue;}
            batch.push({ path: file.absolutePath, relativePath: file.relativePath, matches, more });
            lines += matches.length;
            if (lines >= LINE_SEARCH_RESULT_LIMIT) {
                truncated = true;
                return;
            }
        }
    };

    for await (const entry of walkWorkspace(rootPath, signal)) {
        if (signal.aborted) {return { cancelled: true, truncated: false };}
        if (entry === null) {
            await searchPending();
            await flush(false);
            if (truncated) {break;}
            await yieldToEventLoop();
            if (now() - startedAt > LINE_SEARCH_TIME_BUDGET_MS) {
                truncated = true;
                break;
            }
            continue;
        }
        if (!entry.isFile || !isWorkspaceDocumentFile(entry.relativePath)) {continue;}
        pending.push({ relativePath: entry.relativePath, absolutePath: entry.absolutePath });
        if (pending.length >= READ_CONCURRENCY) {
            await searchPending();
            await flush(false);
            if (truncated) {break;}
        }
    }

    if (signal.aborted) {return { cancelled: true, truncated: false };}
    if (!truncated) {await searchPending();}
    await flush(true);
    return { cancelled: false, truncated };
}
