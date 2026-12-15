export type NoteOpen = { count: number; last: number };
export type NoteOpens = Record<string, NoteOpen>;

const DAY_MS = 86_400_000;
const MAX_ENTRIES = 2000;

export const noteOpensKey = (workspaceKey: string): string => `writeme.note-opens:${workspaceKey}`;

export function readNoteOpens(workspaceKey: string): NoteOpens {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(noteOpensKey(workspaceKey)) ?? "{}");
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {return {};}
        return Object.fromEntries(
            Object.entries(parsed).filter(
                (entry): entry is [string, NoteOpen] =>
                    typeof (entry[1] as NoteOpen | null)?.count === "number" &&
                    typeof (entry[1] as NoteOpen | null)?.last === "number",
            ),
        );
    } catch {
        return {};
    }
}

/** Counts one more time that a note was opened, and keeps the notes opened most recently. */
export function recordNoteOpen(workspaceKey: string, noteId: string, now = Date.now()): NoteOpens {
    const opens = readNoteOpens(workspaceKey);
    opens[noteId] = { count: (opens[noteId]?.count ?? 0) + 1, last: now };
    const kept = Object.entries(opens)
        .toSorted((left, right) => right[1].last - left[1].last)
        .slice(0, MAX_ENTRIES);
    const next = Object.fromEntries(kept);
    try {
        localStorage.setItem(noteOpensKey(workspaceKey), JSON.stringify(next));
    } catch {
        // storage is full or off: ranking falls back to the order of the search
    }
    return next;
}

/** How much a note was used: many opens count, and recent opens count more. Zero for a note nobody opened. */
export function noteOpenScore(open: NoteOpen | undefined, now = Date.now()): number {
    if (!open) {return 0;}
    const days = Math.max(0, now - open.last) / DAY_MS;
    return Math.log2(1 + open.count) * 6 + 24 * 0.5 ** (days / 3);
}
