import { compactShortcut, mapShortcutOS } from "@/app/elements/shortcut-items";
import { effectiveSequence, effectiveShortcuts } from "./key-bindings";
import { findCommand } from "./registry";
import { useKeyOverrides, useSequenceChord } from "./use-key-settings";

/** The key of a command as the user set it: its shortcut, else its key sequence. Undefined when it has none. */
function useCommandKey(commandId: string): string | undefined {
    const chord = useSequenceChord();
    const overrides = useKeyOverrides();
    const command = findCommand(commandId);
    if (!command) {return undefined;}
    const shortcut = effectiveShortcuts(command, overrides)[0];
    if (shortcut) {return shortcut;}
    const sequence = effectiveSequence(command, overrides);
    return sequence ? `${chord} ${sequence}` : undefined;
}

/** The key of a command, for a tooltip. */
export function useKeyHint(commandId: string): string | undefined {
    const key = useCommandKey(commandId);
    return key && mapShortcutOS(key);
}

/** The key of a command in a short form, for a small space. */
export function useCompactKeyHint(commandId: string): string | undefined {
    const key = useCommandKey(commandId);
    return key && compactShortcut(key);
}

/** A tooltip with the key of the command after the text, when it has one. */
export const withKeyHint = (text: string, hint: string | undefined): string => (hint ? `${text} (${hint})` : text);
