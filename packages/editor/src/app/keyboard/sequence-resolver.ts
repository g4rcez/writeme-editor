import type { SequenceEntry } from "./key-bindings";

export type SequenceStep =
    | { kind: "pending"; keys: ReadonlyArray<string> }
    | { kind: "match"; keys: ReadonlyArray<string>; commandId: string }
    | { kind: "miss"; keys: ReadonlyArray<string> };

const startsWith = (entry: SequenceEntry, keys: ReadonlyArray<string>): boolean =>
    entry.keys.length >= keys.length && keys.every((key, index) => entry.keys[index] === key);

/** Adds one key to the keys typed so far. */
export function stepSequence(
    entries: ReadonlyArray<SequenceEntry>,
    typed: ReadonlyArray<string>,
    key: string,
): SequenceStep {
    const keys = [...typed, key];
    const candidates = entries.filter((entry) => startsWith(entry, keys));
    if (candidates.length === 0) {return { kind: "miss", keys };}
    const exact = candidates.find((entry) => entry.keys.length === keys.length);
    return exact ? { kind: "match", keys, commandId: exact.commandId } : { kind: "pending", keys };
}

export type SequenceOption = {
    key: string;
    /** The command a key runs, or null when more keys follow. */
    commandId: string | null;
};

/** The keys that can come next after the keys typed so far. */
export function sequenceOptions(
    entries: ReadonlyArray<SequenceEntry>,
    typed: ReadonlyArray<string>,
): Array<SequenceOption> {
    const options = new Map<string, SequenceOption>();
    for (const entry of entries) {
        if (!startsWith(entry, typed) || entry.keys.length <= typed.length) {continue;}
        const key = entry.keys[typed.length]!;
        const isLast = entry.keys.length === typed.length + 1;
        const existing = options.get(key);
        if (!existing || (existing.commandId !== null && !isLast)) {
            options.set(key, { key, commandId: isLast ? entry.commandId : null });
        }
    }
    return [...options.values()].toSorted((a, b) => a.key.localeCompare(b.key));
}
