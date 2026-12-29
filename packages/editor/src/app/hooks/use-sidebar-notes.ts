import { useDeferredValue, useMemo } from "react";
import type { Note } from "@/store/note";
import { useLayoutStore } from "@/app/contexts/layout-context";
import { filterNotesByQuery } from "@/lib/note-search";
import { useGlobalStore } from "@/store/global.store";
import { useNotesWithTags } from "./use-notes-with-tags";

type SortBy = "updatedAt" | "createdAt" | "alphabetical";

export function useSidebarNotes(options?: { sortBy?: SortBy }) {
    const sortBy = options?.sortBy ?? "createdAt";
    const [state] = useGlobalStore((state) => ({ notes: state.notes, directory: state.directory }));
    const [layoutState] = useLayoutStore((s) => ({ searchQuery: s.searchQuery }));
    const uniqueNotes = useMemo(() => {
        const notes = new Map<string, Note>();
        for (const note of state.notes) {
            const existing = notes.get(note.id);
            if (!existing || note.updatedAt > existing.updatedAt) {notes.set(note.id, note);}
        }
        return [...notes.values()];
    }, [state.notes]);
    const { notes: innerNotes, loading, error } = useNotesWithTags(uniqueNotes, state.directory);

    const searchQuery = useDeferredValue(layoutState.searchQuery);
    const filteredNotes = useMemo(() => {
        const result = innerNotes.filter(
            (note) =>
                note.noteType === "note" ||
                note.noteType === "meeting-note" ||
                note.noteType === "freehand" ||
                note.noteType === "task",
        );
        if (searchQuery.trim()) {
            // Search results are already ordered by fzf compatibility.
            return filterNotesByQuery(result, searchQuery);
        }

        if (sortBy === "alphabetical") {
            return [...result].sort((a, b) => a.title.localeCompare(b.title));
        }
        if (sortBy === "createdAt") {
            return [...result].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return [...result].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    }, [innerNotes, searchQuery, sortBy]);

    return {
        loading,
        error,
        notes: filteredNotes,
    };
}
