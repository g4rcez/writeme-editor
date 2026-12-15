import type { PickerSource } from "../types";
import { fuzzyFilter } from "./fuzzy-filter";
import { isListedNote, noteItem } from "./note-items";

export const favoritesSource: PickerSource = {
    id: "favorites",
    label: "Favorites",
    dialogName: "Favorites",
    placeholder: "Find a favorite note…",
    empty: () => "No favorites yet. Press Alt+F on a note in any list to star it.",
    items(query, env) {
        const favorites = env.notes
            .filter((note) => note.favorite && isListedNote(note))
            .toSorted((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime());
        return fuzzyFilter(
            favorites.map((note) => noteItem(note, env)),
            query,
        );
    },
};
