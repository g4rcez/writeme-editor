import type { Note } from "@/store/note";

/** Notes people write by hand: not the drawings, boards and the like, and not the ones in the trash. */
export const isStartNote = (note: Note): boolean =>
    note.deletedAt === null && (note.noteType === "note" || note.noteType === "meeting-note" || note.noteType === "task");

export const byRecentEdit = (left: Note, right: Note): number =>
    new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();

/** The notes edited last, newest first. */
export const recentNotes = (notes: ReadonlyArray<Note>, limit: number): Array<Note> =>
    notes.filter(isStartNote).toSorted(byRecentEdit).slice(0, limit);
