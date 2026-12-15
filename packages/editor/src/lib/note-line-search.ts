import { isElectron } from "@/lib/is-electron";
import {
    compileLineMatcher,
    LINE_SEARCH_RESULT_LIMIT,
    LINE_SEARCH_TIME_BUDGET_MS,
    type LineRange,
    type LineSearchOptions,
    searchTextLines,
} from "@/lib/line-search";
import { ensureNoteContents } from "@/lib/note-contents";
import { globalState } from "@/store/global.store";
import { isNoteStub, type Note, NoteType } from "@/store/note";
import type { LineSearchEvent } from "@/types/tree";

/** One line of a note that matches the search. */
export type NoteLineHit = {
    noteId: string;
    title: string;
    /** The folder of the note, for notes that are files. */
    path?: string;
    line: number;
    text: string;
    ranges: Array<LineRange>;
    /** How many matches of the note come before this line. */
    matchIndex: number;
    /** Where `text` starts in the whole line. */
    offset: number;
};

export type NoteLineSearchSummary = { error?: string; truncated: boolean };

type NoteLineSearchParams = {
    query: string;
    options: LineSearchOptions;
    signal: AbortSignal;
    onBatch: (hits: Array<NoteLineHit>) => void;
    now?: () => number;
};

/** Notes whose content is text that people write. Others hold JSON or binary data. */
const TEXT_NOTE_TYPES = new Set<NoteType>([
    NoteType.note,
    NoteType.quick,
    NoteType.math,
    NoteType["read-it-later"],
    NoteType["meeting-note"],
]);
const WINDOW_CHUNK = 40;
const WINDOW_CHUNK_MS = 12;

const isSearchableNote = (note: Note): boolean => !note.deletedAt && TEXT_NOTE_TYPES.has(note.noteType);
const nextFrame = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

let nextRequest = 0;

function hitsOf(note: Note, matches: ReturnType<typeof searchTextLines>["matches"]): Array<NoteLineHit> {
    return matches.map((match) => ({
        noteId: note.id,
        title: note.title || "Untitled",
        path: note.filePath ?? undefined,
        line: match.line,
        text: match.text,
        ranges: match.ranges,
        matchIndex: match.index,
        offset: match.offset,
    }));
}

/**
 * Searches the lines of the notes. A folder workspace on desktop is searched in the main process, which sends back only
 * the lines that match, so the window does not grow with the folder. Notes that exist only in the window (not files,
 * or already loaded) are searched here, and they win over the file of the same note. Everywhere else every note is loaded
 * and searched here, in chunks that leave the window responsive.
 */
export async function searchNoteLines({
    query,
    options,
    signal,
    onBatch,
    now = Date.now,
}: NoteLineSearchParams): Promise<NoteLineSearchSummary> {
    const matcher = compileLineMatcher(query, options);
    if (!matcher.ok) {return { error: matcher.error, truncated: false };}
    if (matcher.empty) {return { truncated: false };}

    const startedAt = now();
    const state = globalState();
    const directory = state.directory;
    const useMainProcess = isElectron() && Boolean(directory) && typeof window.electronAPI?.fs?.startLineSearch === "function";
    let lines = 0;
    let truncated = false;
    const emit = (hits: Array<NoteLineHit>): void => {
        if (signal.aborted || hits.length === 0) {return;}
        const room = LINE_SEARCH_RESULT_LIMIT - lines;
        const kept = hits.slice(0, Math.max(0, room));
        lines += kept.length;
        if (hits.length > kept.length || lines >= LINE_SEARCH_RESULT_LIMIT) {truncated = true;}
        if (kept.length > 0) {onBatch(kept);}
    };

    if (useMainProcess) {
        // Database-only notes of a folder workspace have no file for the main process to read.
        const databaseOnly = state.notes.filter((note) => !note.filePath && isSearchableNote(note) && isNoteStub(note));
        if (databaseOnly.length > 0) {await ensureNoteContents(databaseOnly.map((note) => note.id));}
    } else {
        await ensureNoteContents();
    }
    if (signal.aborted) {return { truncated: false };}

    const notes = globalState().notes.filter(isSearchableNote);
    // Notes whose content is already here are searched here. In a folder workspace they may hold changes that no file has yet.
    const inWindow = notes.filter((note) => !isNoteStub(note));
    const covered = new Set(inWindow.map((note) => note.id));

    let chunkStartedAt = now();
    for (const [index, note] of inWindow.entries()) {
        if (signal.aborted || truncated) {break;}
        if (now() - startedAt > LINE_SEARCH_TIME_BUDGET_MS) {
            truncated = true;
            break;
        }
        const { matches } = searchTextLines(note.content ?? "", matcher);
        emit(hitsOf(note, matches));
        if ((index + 1) % WINDOW_CHUNK === 0 || now() - chunkStartedAt > WINDOW_CHUNK_MS) {
            await nextFrame();
            chunkStartedAt = now();
        }
    }
    if (signal.aborted || !useMainProcess || truncated) {return { truncated: truncated && !signal.aborted };}

    const byPath = new Map(notes.filter((note) => note.filePath).map((note) => [note.filePath!, note] as const));
    const api = window.electronAPI.fs;
    const requestId = `line-search-${++nextRequest}`;

    return new Promise<NoteLineSearchSummary>((resolve) => {
        let finished = false;
        const finish = (summary: NoteLineSearchSummary): void => {
            if (finished) {return;}
            finished = true;
            unsubscribe();
            signal.removeEventListener("abort", onAbort);
            resolve(summary);
        };
        const onAbort = (): void => {
            void api.cancelLineSearch(requestId).catch(() => undefined);
            finish({ truncated: false });
        };
        const unsubscribe = api.onLineSearchEvent((event: LineSearchEvent) => {
            if (event.requestId !== requestId || finished) {return;}
            if (event.type === "batch") {
                const hits = event.files.flatMap((file) => {
                    const note = byPath.get(file.path);
                    if (!note || covered.has(note.id)) {return [];}
                    return hitsOf(note, file.matches);
                });
                emit(hits);
                if (truncated) {
                    void api.cancelLineSearch(requestId).catch(() => undefined);
                    finish({ truncated: true });
                }
            } else if (event.type === "error") {
                finish({ error: event.error, truncated });
            } else {
                finish({ truncated: truncated || event.truncated });
            }
        });
        signal.addEventListener("abort", onAbort, { once: true });
        api.startLineSearch({ rootPath: directory!, query, requestId, options })
            .then((started) => {
                if (!started.success) {finish({ error: started.error, truncated });}
            })
            .catch((error: unknown) => {
                finish({ error: error instanceof Error ? error.message : "The text search failed.", truncated });
            });
    });
}
