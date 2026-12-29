import { notificationRef } from "@/app/notification-ref";
import { saveNoteTitle } from "@/app/note-title";
import { globalDispatch } from "@/store/global.store";
import { isNoteStub, Note } from "@/store/note";
import { repositories } from "@/store/repositories";
import { uiDispatch } from "@/store/ui.store";

const reportError = (error: unknown, fallback: string): void =>
    uiDispatch.setError(error instanceof Error ? error.message : fallback);

/** A note of a list can be a stub without content. Writing one would erase the note, so the full note is loaded first. */
async function fullNote(listed: Note): Promise<Note | null> {
    return isNoteStub(listed) ? ((await repositories.notes.getOne(listed.id)) ?? null) : listed;
}

/** Returns whether the note was saved. */
export async function toggleNoteFavorite(listed: Note): Promise<boolean> {
    try {
        const note = await fullNote(listed);
        if (!note) {return false;}
        const updated = Note.parse({ ...note, favorite: !note.favorite });
        await repositories.notes.update(updated.id, updated);
        globalDispatch.syncNoteFromRepository(updated);
        return true;
    } catch (error) {
        reportError(error, "Failed to update favorites");
        return false;
    }
}

export function renameNoteWithPrompt(note: Note): void {
    uiDispatch.setPrompt({
        open: true,
        title: "Rename note",
        initialValue: note.title,
        placeholder: "Note title",
        onConfirm: (title) => {
            saveNoteTitle(note, title, globalDispatch).catch((error: unknown) => reportError(error, "Failed to rename"));
        },
    });
}

export function trashNoteWithConfirm(note: Note): void {
    uiDispatch.setConfirm({
        open: true,
        type: "danger",
        title: "Move to Trash?",
        message: `"${note.title || "Untitled"}" will move to the Trash. You can restore it from there.`,
        confirmText: "Move to Trash",
        onConfirm: () => {
            uiDispatch.clearConfirm();
            globalDispatch
                .deleteNote(note.id)
                .then(() =>
                    notificationRef.current?.(<span>"{note.title}" moved to Trash.</span>, {
                        theme: "success",
                        closable: true,
                        timeout: 4000,
                    }),
                )
                .catch((error: unknown) => reportError(error, "Failed to move the note to the Trash"));
        },
        onCancel: () => uiDispatch.clearConfirm(),
    });
}
