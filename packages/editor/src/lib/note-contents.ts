import { useEffect } from "react";
import { mapConcurrent } from "@/lib/map-concurrent";
import { globalDispatch, globalState, repositories, useGlobalStore } from "@/store/global.store";
import { isNoteStub, type Note } from "@/store/note";

/**
 * In a folder workspace the app starts with a list of titles, so the notes of the list have no content ("stubs") until
 * something needs it. Features that read the text of listed notes load it through this module.
 */

const READ_CONCURRENCY = 16;

let loadingAll: Promise<void> | null = null;

function loadAllContents(): Promise<void> {
    loadingAll ??= (async () => {
        const workspace = globalState().directory;
        const notes = await repositories.notes.getAll();
        if (globalState().directory === workspace) {globalDispatch.notes(notes);}
    })().finally(() => {
        loadingAll = null;
    });
    return loadingAll;
}

async function loadContentsOf(ids: ReadonlyArray<string>): Promise<void> {
    const wanted = new Set(ids);
    const stubs = globalState().notes.filter((note) => wanted.has(note.id) && isNoteStub(note));
    if (stubs.length === 0) {return;}
    const workspace = globalState().directory;
    const loaded = await mapConcurrent(stubs, READ_CONCURRENCY, (note) => repositories.notes.getOne(note.id));
    if (globalState().directory !== workspace) {return;}
    const byId = new Map(loaded.flatMap((note) => (note ? [[note.id, note] as const] : [])));
    globalDispatch.notes(globalState().notes.map((note) => byId.get(note.id) ?? note));
}

/** Loads the content of the listed notes: of every note, or only of `ids`. */
export function ensureNoteContents(ids?: ReadonlyArray<string>): Promise<void> {
    return ids ? loadContentsOf(ids) : loadAllContents();
}

/**
 * Loads the content that a view needs while it shows, and again when the list gets new stubs. Pass "all", the ids of the
 * notes that show, or false. Returns false while some of that content is still missing.
 */
export function useNoteContents(wanted: "all" | ReadonlyArray<string> | false): boolean {
    const ids = Array.isArray(wanted) ? new Set<string>(wanted) : null;
    const [state] = useGlobalStore((current) => ({ notes: current.notes }));
    const missing =
        wanted === false
            ? ""
            : (state.notes ?? [])
                  .filter((note: Note) => isNoteStub(note) && (!ids || ids.has(note.id)))
                  .map((note: Note) => note.id)
                  .join("\n");

    useEffect(() => {
        if (!missing) {return;}
        ensureNoteContents(wanted === "all" ? undefined : missing.split("\n")).catch((error: unknown) => {
            console.error("Failed to load note contents:", error);
        });
    }, [missing, wanted === "all"]);

    return !missing;
}
