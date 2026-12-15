import type { Note } from "@/store/note";

export type NoteSort = "edited" | "created" | "name";

const SORTS: ReadonlyArray<NoteSort> = ["edited", "created", "name"];

type Filterable = Pick<Note, "tags" | "noteType" | "filePath" | "updatedAt">;

export type FilterWords = {
    /** What is left of the query for matching titles. */
    text: string;
    tags: Array<string>;
    type: string | null;
    folder: string | null;
    after: Date | null;
    before: Date | null;
    /** How to order the notes, from `sort:`. It orders the list and is not a filter, so a View does not keep it. */
    sort: NoteSort | null;
    /** The filter words that are not shown as a filter yet, such as `tag:` with nothing after it. */
    active: Array<string>;
};

const WORD = /^(tag|type|in|after|before|sort):(.+)$/iu;

function dayStart(value: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
    if (!match) {return null;}
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

/**
 * The filter words of a search: `tag:x`, `type:x`, `in:folder`, `after:2026-01-31` and `before:2026-01-31`, and `sort:` with
 * `edited`, `created` or `name`. A word with
 * a value that does not make sense, like a date that does not exist, stays in the text.
 */
export function parseFilterWords(query: string): FilterWords {
    const result: FilterWords = { text: "", tags: [], type: null, folder: null, after: null, before: null, sort: null, active: [] };
    const rest: Array<string> = [];
    for (const word of query.split(/\s+/u).filter(Boolean)) {
        const match = WORD.exec(word);
        const name = match?.[1]?.toLowerCase();
        const value = match?.[2] ?? "";
        if (name === "tag") {result.tags.push(value.replace(/^#/u, "").toLowerCase());}
        else if (name === "type") {result.type = value.toLowerCase();}
        else if (name === "in") {result.folder = value.toLowerCase();}
        else if (name === "sort") {
            const sort = SORTS.find((candidate) => candidate === value.toLowerCase());
            if (!sort) {
                rest.push(word);
                continue;
            }
            result.sort = sort;
            continue;
        }
        else if (name === "after" || name === "before") {
            const date = dayStart(value);
            if (!date) {
                rest.push(word);
                continue;
            }
            if (name === "after") {result.after = date;}
            else {
                date.setDate(date.getDate() + 1);
                result.before = date;
            }
        } else {
            rest.push(word);
            continue;
        }
        result.active.push(word);
    }
    result.text = rest.join(" ");
    return result;
}

export const hasFilterWords = (words: FilterWords): boolean => words.active.length > 0;

/** True when the note passes every filter word. A search without filter words passes every note. */
export function matchesFilterWords(note: Filterable, words: FilterWords): boolean {
    if (words.tags.length > 0) {
        const tags = new Set(note.tags.map((tag) => tag.toLowerCase()));
        if (!words.tags.every((tag) => tags.has(tag))) {return false;}
    }
    if (words.type !== null && String(note.noteType).toLowerCase() !== words.type) {return false;}
    if (words.folder !== null) {
        const folders = (note.filePath ?? "").toLowerCase().split(/[\\/]/u).slice(0, -1);
        if (!folders.includes(words.folder)) {return false;}
    }
    const updated = new Date(note.updatedAt).getTime();
    if (words.after && updated < words.after.getTime()) {return false;}
    if (words.before && updated >= words.before.getTime()) {return false;}
    return true;
}
