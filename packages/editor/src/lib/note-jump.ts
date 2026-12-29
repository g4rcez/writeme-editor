import { useEffect, useRef } from "react";

/** A place in a note to go to: a line, and the text that matched on it. */
export type NoteJumpTarget = {
    noteId: string;
    /** From 1. */
    line: number;
    /** The matched line as written in the Markdown, cut when long. */
    lineText: string;
    /** Where `lineText` starts in the whole line. */
    lineOffset: number;
    /** The match, as positions in `lineText`. */
    start: number;
    end: number;
    caseSensitive: boolean;
    /** How many matches of the note come before this one. */
    matchIndex: number;
};

type Listener = () => void;

let pending: NoteJumpTarget | null = null;
const listeners = new Set<Listener>();

/** Asks for the note to show a place. An editor that shows the note takes it, now or when it has loaded. */
export function requestNoteJump(target: NoteJumpTarget): void {
    pending = target;
    for (const listener of [...listeners]) {listener();}
}

export const peekNoteJump = (noteId: string): NoteJumpTarget | null => (pending?.noteId === noteId ? pending : null);

export function clearNoteJump(target: NoteJumpTarget): void {
    if (pending === target) {pending = null;}
}

/** For tests. */
export function resetNoteJump(): void {
    pending = null;
    listeners.clear();
}

const RETRY_MS = 100;
const RETRY_LIMIT = 50;
/** When to check that a jump stuck, after it was applied. */
const SETTLE_CHECKS_MS = [150, 400, 900];

/**
 * Lets an editor take the jump that was asked for its note. `apply` returns false while the note is not ready, and the
 * hook tries again for a few seconds. A note that opens from a search is mounted after the request, and a note that is
 * already open gets it at once. `holds` tells whether the editor still shows the jump a moment later: an editor that
 * focuses the start of the note while it mounts can undo it, and then it is applied again.
 */
export function useNoteJump(
    noteId: string | undefined,
    apply: (target: NoteJumpTarget) => boolean,
    holds?: (target: NoteJumpTarget) => boolean,
): void {
    const applyRef = useRef(apply);
    applyRef.current = apply;
    const holdsRef = useRef(holds);
    holdsRef.current = holds;

    useEffect(() => {
        if (!noteId) {return;}
        let timer: ReturnType<typeof setTimeout> | undefined;
        const settleTimers = new Set<ReturnType<typeof setTimeout>>();
        let attempts = 0;
        const attempt = (): void => {
            const target = peekNoteJump(noteId);
            if (!target) {return;}
            if (applyRef.current(target)) {
                clearNoteJump(target);
                for (const delay of SETTLE_CHECKS_MS) {
                    const check = setTimeout(() => {
                        settleTimers.delete(check);
                        if (holdsRef.current && !holdsRef.current(target)) {applyRef.current(target);}
                    }, delay);
                    settleTimers.add(check);
                }
                return;
            }
            attempts += 1;
            if (attempts >= RETRY_LIMIT) {
                clearNoteJump(target);
                return;
            }
            timer = setTimeout(attempt, RETRY_MS);
        };
        const onRequest = (): void => {
            attempts = 0;
            clearTimeout(timer);
            attempt();
        };
        listeners.add(onRequest);
        attempt();
        return () => {
            listeners.delete(onRequest);
            clearTimeout(timer);
            for (const check of settleTimers) {clearTimeout(check);}
        };
    }, [noteId]);
}
