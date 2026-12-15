import type { Note } from "@/store/note";

export type TagGroup = { tag: string; noteIds: Array<string> };

type HashtagEntry = { hashtag: string; filename: string };

/**
 * The tags of a workspace with the notes that have them, most used first. A hashtag entry names its note by id, by path
 * or by title, depending on where it was written, and entries of notes that are gone are left out.
 */
export function groupTags(entries: ReadonlyArray<HashtagEntry>, notes: ReadonlyArray<Pick<Note, "id" | "title" | "filePath" | "deletedAt">>): Array<TagGroup> {
    const live = notes.filter((note) => !note.deletedAt);
    const byKey = new Map<string, string>();
    for (const note of live) {byKey.set(note.title, note.id);}
    for (const note of live) {
        if (note.filePath) {byKey.set(note.filePath, note.id);}
    }
    for (const note of live) {byKey.set(note.id, note.id);}

    const groups = new Map<string, Set<string>>();
    for (const entry of entries) {
        const noteId = byKey.get(entry.filename);
        if (!noteId) {continue;}
        const group = groups.get(entry.hashtag);
        if (group) {group.add(noteId);}
        else {groups.set(entry.hashtag, new Set([noteId]));}
    }
    return [...groups.entries()]
        .map(([tag, ids]) => ({ tag, noteIds: [...ids] }))
        .toSorted((left, right) => right.noteIds.length - left.noteIds.length || left.tag.localeCompare(right.tag));
}
