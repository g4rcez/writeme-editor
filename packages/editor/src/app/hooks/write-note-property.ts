import { writeProperty } from "@/lib/properties";
import { globalDispatch, globalState } from "@/store/global.store";
import { repositories } from "@/store/repositories";

let queue: Promise<void> = Promise.resolve();

async function write(noteId: string, key: string, value: unknown): Promise<void> {
    // A listed note can be a stub without content, so the stored note is read again.
    const note = await repositories.notes.getOne(noteId);
    if (!note) {throw new Error("This note no longer exists.");}
    const content = writeProperty(note.content, key, value);
    if (content === note.content) {return;}
    const updated = await repositories.notes.updateContentIfUnchanged(noteId, note, content);
    if (!updated) {throw new Error("The note changed while saving. Try again.");}
    const state = globalState();
    globalDispatch.notes(state.notes.map((item) => (item.id === noteId ? updated : item)));
    if (state.note?.id === noteId) {globalDispatch.setNote(updated);}
}

/** Writes one property into a note. Writes run one after another, so two quick edits do not overwrite each other. */
export function writeNoteProperty(noteId: string, key: string, value: unknown): Promise<void> {
    const next = queue.then(() => write(noteId, key, value));
    queue = next.catch(() => undefined);
    return next;
}
