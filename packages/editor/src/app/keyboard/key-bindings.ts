import type { AppCommand } from "./command-types";

/** What a user changed about the keys of one command. An empty `shortcuts` list or a `null` sequence removes the key. */
export type KeyOverride = { shortcuts?: Array<string>; sequence?: string | null };
export type KeyOverrides = Record<string, KeyOverride>;

export type SequenceEntry = { keys: ReadonlyArray<string>; commandId: string };

export const DEFAULT_SEQUENCE_CHORD = "Mod+;";

export const effectiveShortcuts = (command: AppCommand, overrides: KeyOverrides): ReadonlyArray<string> =>
    overrides[command.id]?.shortcuts ?? command.shortcuts ?? [];

export function effectiveSequence(command: AppCommand, overrides: KeyOverrides): string | null {
    const override = overrides[command.id];
    if (override && override.sequence !== undefined) {return override.sequence;}
    return command.sequence ?? null;
}

export const splitSequence = (sequence: string): Array<string> => sequence.trim().split(/\s+/u).filter(Boolean);

export const formatSequence = (keys: ReadonlyArray<string>): string => keys.join(" ");

const IGNORED_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Dead", "Process", "OS", "AltGraph"]);

/**
 * The key of an event as a sequence writes it: letters in lower case, the space bar as `Space`. A key with Ctrl, Cmd or
 * Alt is not part of a sequence, and neither is a modifier on its own.
 */
export function sequenceKeyOf(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">): string | null {
    if (IGNORED_KEYS.has(event.key) || event.ctrlKey || event.metaKey || event.altKey) {return null;}
    if (event.key === " ") {return "Space";}
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
}

export const sequenceEntries = (
    commands: ReadonlyArray<AppCommand>,
    overrides: KeyOverrides,
): Array<SequenceEntry> =>
    commands.flatMap((command) => {
        const sequence = effectiveSequence(command, overrides);
        const keys = sequence ? splitSequence(sequence) : [];
        return keys.length > 0 ? [{ keys, commandId: command.id }] : [];
    });

const isPrefix = (shorter: ReadonlyArray<string>, longer: ReadonlyArray<string>): boolean =>
    shorter.length <= longer.length && shorter.every((key, index) => key === longer[index]);

/** The commands that already use a key. A sequence also conflicts when one is the start of the other. */
export function findKeyConflicts(
    commands: ReadonlyArray<AppCommand>,
    overrides: KeyOverrides,
    commandId: string,
    candidate: { shortcut?: string; sequence?: string },
): Array<AppCommand> {
    const others = commands.filter((command) => command.id !== commandId);
    if (candidate.shortcut) {
        const wanted = candidate.shortcut.toLowerCase();
        return others.filter((command) =>
            effectiveShortcuts(command, overrides).some((shortcut) => shortcut.toLowerCase() === wanted),
        );
    }
    const wanted = candidate.sequence ? splitSequence(candidate.sequence) : [];
    if (wanted.length === 0) {return [];}
    return others.filter((command) => {
        const sequence = effectiveSequence(command, overrides);
        const keys = sequence ? splitSequence(sequence) : [];
        return keys.length > 0 && (isPrefix(keys, wanted) || isPrefix(wanted, keys));
    });
}

const NAMED_SEQUENCE_KEYS = new Set([
    "Space",
    "Enter",
    "Tab",
    "Backspace",
    "Delete",
    "Home",
    "End",
    "PageUp",
    "PageDown",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
]);

/** A message when the keys of a sequence cannot be typed, or null when they can. */
export function validateSequence(sequence: string): string | null {
    const keys = splitSequence(sequence);
    if (keys.length === 0) {return null;}
    if (keys.length > 4) {return "Use at most four keys.";}
    for (const key of keys) {
        const isNamed = NAMED_SEQUENCE_KEYS.has(key);
        const isCharacter = [...key].length === 1 && key === key.toLowerCase();
        if (!isNamed && !isCharacter) {return `"${key}" is not a key. Use one character, or a name like Enter or Space.`;}
    }
    return null;
}
