import type { LineRange } from "@/lib/line-search";
import { type NoteLineHit, searchNoteLines } from "@/lib/note-line-search";
import type { Note } from "@/store/note";
import { openNoteAtHit } from "../open-note";
import type { PickerEnv, PickerItem, PickerSource, StreamUpdate } from "../types";
import { noteFolder } from "./note-items";

/** A line is shown without its indentation, and the ranges move with it. */
function trimLine(hit: NoteLineHit): { title: string; highlight: Array<LineRange> } {
    const lead = hit.text.length - hit.text.trimStart().length;
    return {
        title: hit.text.trim(),
        highlight: hit.ranges.map(([start, end]) => [Math.max(0, start - lead), Math.max(0, end - lead)] as const),
    };
}

/** The items of a search so far: each note with the lines that matched, in the order the notes were found. */
export function groupHits(hits: ReadonlyArray<NoteLineHit>, env: Pick<PickerEnv, "notes" | "directory" | "commandContext">, caseSensitive: boolean): Array<PickerItem> {
    const byNote = new Map<string, Array<NoteLineHit>>();
    for (const hit of hits) {
        const group = byNote.get(hit.noteId);
        if (group) {group.push(hit);}
        else {byNote.set(hit.noteId, [hit]);}
    }
    const notes = new Map<string, Note>(env.notes.map((note) => [note.id, note]));
    const items: Array<PickerItem> = [];
    for (const [noteId, group] of byNote) {
        const note = notes.get(noteId);
        items.push({
            id: `header:${noteId}`,
            header: true,
            title: group[0]!.title,
            subtitle: note ? noteFolder(note, env.directory) : undefined,
            tag: `${group.length}`,
            run: () => undefined,
        });
        for (const hit of group.toSorted((left, right) => left.line - right.line)) {
            const { title, highlight } = trimLine(hit);
            items.push({
                hit,
                note,
                title,
                highlight,
                id: `${noteId}:${hit.line}:${hit.matchIndex}`,
                tag: `:${hit.line}`,
                run: ({ split }) => openNoteAtHit(hit, caseSensitive, env.commandContext.navigate, { split }),
            });
        }
    }
    return items;
}

const countNotes = (hits: ReadonlyArray<NoteLineHit>): number => new Set(hits.map((hit) => hit.noteId)).size;

export const textSource: PickerSource = {
    id: "text",
    label: "Text",
    dialogName: "Search text in notes",
    placeholder: "Search the text of your notes…",
    items: () => [],
    stream(query, env, options, signal, publish) {
        if (!query.trim()) {
            publish({ items: [], status: "idle" });
            return;
        }
        const hits: Array<NoteLineHit> = [];
        const snapshot = (status: StreamUpdate["status"], message?: string): void => {
            if (signal.aborted) {return;}
            publish({
                status,
                message,
                items: groupHits(hits, env, options.caseSensitive),
                summary: { lines: hits.length, notes: countNotes(hits) },
            });
        };
        snapshot("searching");
        searchNoteLines({
            query,
            options,
            signal,
            onBatch: (batch) => {
                hits.push(...batch);
                snapshot("searching");
            },
        })
            .then((summary) => {
                if (summary.error) {snapshot("error", summary.error);}
                else {snapshot("done", summary.truncated ? "Showing the first lines found. Narrow the search to see more." : undefined);}
            })
            .catch((error: unknown) => {
                snapshot("error", error instanceof Error ? error.message : "The search failed.");
            });
    },
};
