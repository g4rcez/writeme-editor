import type { FilterWords } from "@/lib/note-filter-words";
import { hasFilterWords } from "@/lib/note-filter-words";
import { buildNoteSearchFilterQuery, EMPTY_NOTE_SEARCH_FILTERS } from "@/lib/note-search-filters";
import { quoteQueryString } from "@/lib/views/query-builder";
import { repositories } from "@/store/repositories";
import { View } from "@/store/repositories/entities/view";

const isoDay = (date: Date): string => {
    const pad = (value: number): string => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** Why a search cannot be saved as a View, or null when it can. A View keeps filters, never the text of a search. */
export function saveAsViewBlocker(words: FilterWords): string | null {
    if (!hasFilterWords(words)) {return "Add a filter, such as tag:work, to save a View.";}
    if (words.text.trim()) {return "A search for text cannot be saved. Remove the text and keep the filters.";}
    return null;
}

/** The query of a View that holds the filter words of a search. */
export function viewQueryFromFilterWords(words: FilterWords): string {
    const filters = {
        ...EMPTY_NOTE_SEARCH_FILTERS,
        tags: words.tags,
        noteType: words.type ?? "",
        updatedAfter: words.after ? isoDay(words.after) : "",
        // `before:` includes the whole day, so the filter holds the day itself.
        updatedBefore: words.before ? isoDay(new Date(words.before.getTime() - 1)) : "",
    };
    const base = buildNoteSearchFilterQuery(filters);
    if (words.folder === null) {return base;}
    const folder = words.folder;
    const inFolder = `(filePath CONTAINS ${quoteQueryString(`/${folder}/`)} OR filePath CONTAINS ${quoteQueryString(`\\${folder}\\`)})`;
    return base ? `${base} AND ${inFolder}` : `WHERE ${inFolder}`;
}

/** Saves the filter words as a View, and returns it. */
export async function saveFilterWordsAsView(title: string, words: FilterWords): Promise<View> {
    const blocker = saveAsViewBlocker(words);
    if (blocker) {throw new Error(blocker);}
    const name = title.trim();
    if (!name) {throw new Error("Name the View.");}
    const now = new Date();
    const view = new View(
        crypto.randomUUID(),
        name,
        viewQueryFromFilterWords(words),
        [{ field: "title", label: "Title" }],
        "table",
        "updatedAt",
        "DESC",
        {},
        now,
        now,
    );
    await repositories.views.save(view);
    return view;
}
