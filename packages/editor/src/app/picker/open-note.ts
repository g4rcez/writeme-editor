import type { NavigateFunction } from "react-router-dom";
import { getExistingDailyQuickNote } from "@/lib/daily-quick-note";
import { OPEN_EDITOR_NOTE_EVENT } from "@/lib/editor-tab-drag";
import { type NoteJumpTarget, requestNoteJump } from "@/lib/note-jump";
import type { NoteLineHit } from "@/lib/note-line-search";
import { isFloatingEditorWindow } from "@/lib/window-mode";
import { globalDispatch, globalState } from "@/store/global.store";
import { isNoteStub } from "@/store/note";
import { repositories } from "@/store/repositories";
import { uiDispatch } from "@/store/ui.store";

let openVersion = 0;

/** A newer open replaces an older one that is still loading. */
export function cancelPendingNoteOpen(): void {
    openVersion += 1;
}

/**
 * Opens a note. The main window follows the route. The floating editor has no routes for notes: it loads the latest
 * content of the note into its one editor.
 */
export async function openNote(noteId: string, navigate: NavigateFunction): Promise<void> {
    const version = ++openVersion;
    if (!isFloatingEditorWindow) {
        navigate(`/note/${noteId}`);
        return;
    }
    const state = globalState();
    const listed = state.note?.id === noteId ? state.note : state.notes.find((note) => note.id === noteId);
    const cached = isNoteStub(listed) ? undefined : listed;
    try {
        const loaded = cached ?? (await repositories.notes.getOne(noteId));
        const current = globalState();
        if (version !== openVersion || current.directory !== state.directory) {return;}
        const found = current.note?.id === noteId ? current.note : current.notes.find((note) => note.id === noteId);
        const note = found && !isNoteStub(found) ? found : loaded;
        if (!note || note.deletedAt) {
            uiDispatch.setError("This note is no longer available.");
            return;
        }
        globalDispatch.syncNoteFromRepository(note);
        globalDispatch.setNote(note);
        navigate("/floating-editor");
    } catch {
        if (version === openVersion && globalState().directory === state.directory) {
            uiDispatch.setError("Could not open this note. Try again.");
        }
    }
}

/** Opens each note in a tab, and shows the last. */
export async function openNotes(noteIds: ReadonlyArray<string>, navigate: NavigateFunction): Promise<void> {
    const last = noteIds.at(-1);
    if (last === undefined) {return;}
    if (isFloatingEditorWindow || noteIds.length === 1) {
        await openNote(last, navigate);
        return;
    }
    for (const noteId of noteIds.slice(0, -1)) {await globalDispatch.addTab(noteId);}
    await openNote(last, navigate);
}

/**
 * Opens a note next to the one that is open. Editor panes take the note when they are showing. Without them the note
 * opens as usual, until keyboard splits arrive.
 */
export async function openNoteBeside(noteId: string, navigate: NavigateFunction): Promise<void> {
    const event = new CustomEvent(OPEN_EDITOR_NOTE_EVENT, { detail: noteId, cancelable: true });
    if (!window.dispatchEvent(event)) {return;}
    await openNote(noteId, navigate);
}

/** Opens the note of today, or asks for one to be created when there is none. */
export async function openTodayNote(navigate: NavigateFunction): Promise<void> {
    try {
        const existing = await getExistingDailyQuickNote(new Date());
        if (existing) {
            await openNote(existing.id, navigate);
        } else {
            globalDispatch.setCreateNoteDialog({ isOpen: true, type: "quick" });
        }
    } catch (error) {
        uiDispatch.setError(error instanceof Error ? error.message : "Failed to open today's note.");
    }
}

/** Opens a note and selects `start` to `end` of the text of one of its lines, in either editor mode. */
export async function openNoteAtLine(
    target: Omit<NoteJumpTarget, "noteId"> & { noteId: string },
    navigate: NavigateFunction,
    options: { split: boolean },
): Promise<void> {
    requestNoteJump(target);
    await (options.split ? openNoteBeside(target.noteId, navigate) : openNote(target.noteId, navigate));
}

/** Opens a note at the line that a text search found, and selects the match. */
export function openNoteAtHit(
    hit: NoteLineHit,
    caseSensitive: boolean,
    navigate: NavigateFunction,
    options: { split: boolean },
): Promise<void> {
    const [start, end] = hit.ranges[0] ?? [0, 0];
    return openNoteAtLine(
        {
            noteId: hit.noteId,
            line: hit.line,
            lineText: hit.text,
            lineOffset: hit.offset,
            start,
            end,
            caseSensitive,
            matchIndex: hit.matchIndex,
        },
        navigate,
        options,
    );
}
