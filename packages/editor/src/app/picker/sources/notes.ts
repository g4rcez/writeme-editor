import { type FilterWords, hasFilterWords, matchesFilterWords, type NoteSort, parseFilterWords } from "@/lib/note-filter-words";
import { noteOpenScore } from "@/lib/note-opens";
import { fzfScore } from "@/lib/note-search";
import type { Note } from "@/store/note";
import { saveAsViewBlocker, saveFilterWordsAsView } from "@/lib/save-view";
import { uiDispatch } from "@/store/ui.store";
import { openTodayNote } from "../open-note";
import { reportFailure } from "./notify";
import type { PickerEnv, PickerItem, PickerSource } from "../types";
import { isListedNote, noteItem } from "./note-items";

/** Enough rows to scroll for a long time, and few enough to list and rank at every key. */
export const MAX_NOTE_ITEMS = 500;

/** How much opening a note counts, next to how well the text matches. */
const OPEN_WEIGHT = 0.4;

/** How well a text matches the title, the folder or the tags of a note. Null when it does not match. */
export function scoreNote(note: Note, text: string): number | null {
    const candidates = [
        [fzfScore(text, note.title), 30],
        [fzfScore(text, note.tags.join(" ")), 20],
        [fzfScore(text, note.filePath), 5],
    ] as const;
    let best: number | null = null;
    for (const [score, weight] of candidates) {
        if (score === null) {continue;}
        if (best === null || score + weight > best) {best = score + weight;}
    }
    return best;
}

const byUse = (env: Pick<PickerEnv, "opens" | "now">) => (left: Note, right: Note) =>
    noteOpenScore(env.opens[right.id], env.now) - noteOpenScore(env.opens[left.id], env.now) ||
    new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();

export function rankNotes(notes: ReadonlyArray<Note>, text: string, env: Pick<PickerEnv, "opens" | "now">): Array<Note> {
    const trimmed = text.trim();
    if (!trimmed) {return notes.toSorted(byUse(env));}
    const scored: Array<{ note: Note; score: number }> = [];
    for (const note of notes) {
        const score = scoreNote(note, trimmed);
        if (score !== null) {scored.push({ note, score: score + noteOpenScore(env.opens[note.id], env.now) * OPEN_WEIGHT });}
    }
    return scored.toSorted((left, right) => right.score - left.score).map(({ note }) => note);
}

const SORTERS: Record<NoteSort, (left: Note, right: Note) => number> = {
    edited: (left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
    created: (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
    name: (left, right) => left.title.localeCompare(right.title),
};

/** The notes that match the text, in the order that `sort:` asked for instead of by how well they match. */
export function sortNotes(notes: ReadonlyArray<Note>, sort: NoteSort, text: string): Array<Note> {
    const trimmed = text.trim();
    const matching = trimmed ? notes.filter((note) => scoreNote(note, trimmed) !== null) : notes;
    return matching.toSorted(SORTERS[sort]);
}

const TODAY = "today";

/** A search made only of filter words can be saved as a View. A search for text cannot, and the list says so. */
function saveAsViewItems(words: FilterWords, env: PickerEnv): Array<PickerItem> {
    if (!hasFilterWords(words)) {return [];}
    if (saveAsViewBlocker(words)) {
        return [{ id: "save-view-blocked", header: true, title: "Remove the text to save these filters as a View.", run: () => undefined }];
    }
    return [
        {
            id: "save-view",
            title: "Save these filters as a View…",
            tag: "View",
            run: () =>
                uiDispatch.setPrompt({
                    open: true,
                    title: "Save as View",
                    initialValue: "",
                    placeholder: "Name of the View",
                    onConfirm: (title) => {
                        saveFilterWordsAsView(title, words)
                            .then((view) => env.commandContext.navigate(`/views/${view.id}`))
                            .catch((error: unknown) => reportFailure(error, "Could not save this View. Check storage and try again."));
                    },
                }),
        },
    ];
}

export const notesSource: PickerSource = {
    id: "notes",
    label: "Notes",
    dialogName: "Find a note",
    placeholder: "Find a note…  tag:  type:  in:  after:  before:  sort:",
    items(query, env) {
        const words = parseFilterWords(query);
        const pool = env.notes.filter((note) => isListedNote(note) && matchesFilterWords(note, words));
        const ordered = words.sort ? sortNotes(pool, words.sort, words.text) : rankNotes(pool, words.text, env);
        const ranked = ordered.slice(0, MAX_NOTE_ITEMS);
        const items = ranked.map((note) => noteItem(note, env));
        // With nothing found the list says so; the note about saving would take its place.
        const viewItems = saveAsViewItems(words, env).filter((item) => !item.header || items.length > 0);
        const showToday = !words.sort && !hasFilterWords(words) && (!words.text.trim() || TODAY.includes(words.text.trim().toLowerCase()));
        if (!showToday) {return [...viewItems, ...items];}
        const today: PickerItem = {
            id: TODAY,
            title: "Open today's note",
            tag: "Today",
            run: () => openTodayNote(env.commandContext.navigate),
        };
        return [today, ...items];
    },
};
