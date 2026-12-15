import { hasFilterWords, matchesFilterWords, parseFilterWords } from "@/lib/note-filter-words";
import type { Note } from "@/store/note";
import type { PickerSource } from "../types";
import { isListedNote, noteItem } from "./note-items";
import { rankNotes } from "./notes";

export const MAX_RECENT_ITEMS = 50;

/** The notes opened last, and then the notes changed last, so a new workspace has something to show. */
export const recentSource: PickerSource = {
    id: "recent",
    label: "Recent",
    dialogName: "Recent notes",
    placeholder: "Recent notes…",
    items(query, env) {
        const words = parseFilterWords(query);
        const pool = env.notes.filter((note) => isListedNote(note) && matchesFilterWords(note, words));
        const text = words.text.trim();
        const opened = (note: Note): number => env.opens[note.id]?.last ?? 0;
        if (text || hasFilterWords(words)) {
            return rankNotes(pool, text, env)
                .slice(0, MAX_RECENT_ITEMS)
                .map((note) => noteItem(note, env));
        }
        return pool
            .toSorted(
                (left, right) =>
                    opened(right) - opened(left) ||
                    new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
            )
            .slice(0, MAX_RECENT_ITEMS)
            .map((note) => noteItem(note, env));
    },
};
