import { type JSX, useEffect, useMemo } from "react";
import { css } from "@g4rcez/components";
import { mapShortcutOS } from "@/app/elements/shortcut-items";
import { type SequenceOption, sequenceOptions } from "./sequence-resolver";
import { sequenceEntries } from "./key-bindings";
import { sequenceGroupLabel } from "./sequence-groups";
import { sequenceDispatch, useSequenceStore } from "./sequence-store";
import { availableAppCommands, commandTitle, findCommand } from "./registry";
import { useCommandContext } from "./use-command-context";
import { useKeyOverrides, useSequenceChord } from "./use-key-settings";
import type { AppCommand, CommandContext } from "./command-types";

/** How long a sequence waits before the hints show. A sequence typed at speed never shows them. */
export const KEY_HINTS_DELAY_MS = 400;

export type KeyHintRow = { key: string; label: string; command: AppCommand | null; more: boolean };

/** The keys that can come next, with what each does. A command that does not make sense now is left out. */
export function keyHintRows(
    options: ReadonlyArray<SequenceOption>,
    typed: ReadonlyArray<string>,
    context: CommandContext,
    lookup: (id: string) => AppCommand | undefined = findCommand,
): Array<KeyHintRow> {
    return options.flatMap((option): Array<KeyHintRow> => {
        if (option.commandId === null) {
            const label = sequenceGroupLabel([...typed, option.key]) ?? "More keys";
            return [{ key: option.key, label, command: null, more: true }];
        }
        const command = lookup(option.commandId);
        if (!command || (command.when && !command.when(context))) {return [];}
        return [{ key: option.key, label: commandTitle(command), command, more: false }];
    });
}

/**
 * What each next key does, after a pause in a key sequence. It never takes focus, so the sequence keeps going from the
 * keyboard, and its rows can be clicked.
 */
export function KeyHints(): JSX.Element | null {
    const [sequence] = useSequenceStore();
    const context = useCommandContext();
    const overrides = useKeyOverrides();
    const chord = useSequenceChord();
    const entries = useMemo(() => sequenceEntries(availableAppCommands(), overrides), [overrides]);
    const typedKey = sequence.keys.join(" ");

    useEffect(() => {
        if (!sequence.active) {return;}
        const timer = setTimeout(() => sequenceDispatch.setHinting(true), KEY_HINTS_DELAY_MS);
        return () => clearTimeout(timer);
    }, [sequence.active, typedKey]);

    if (!sequence.active || !sequence.hinting) {return null;}

    const rows = keyHintRows(sequenceOptions(entries, sequence.keys), sequence.keys, context);
    const title = sequenceGroupLabel(sequence.keys) ?? "Keys";

    const onRow = (row: KeyHintRow): void => {
        if (row.more) {
            sequenceDispatch.setKeys([...sequence.keys, row.key]);
            return;
        }
        sequenceDispatch.reset();
        void row.command?.run(context);
    };

    return (
        <div
            role="status"
            aria-live="polite"
            data-key-hints
            className="pointer-events-none fixed inset-x-0 bottom-4 z-[2147483646] flex justify-center px-4 print:hidden"
        >
            <div className="pointer-events-auto max-h-[60vh] w-full max-w-[32rem] overflow-y-auto rounded-lg border border-floating-border bg-floating-background p-3 text-floating-foreground shadow-lg">
                <p className="mb-2 flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{title}</span>
                    <span className="font-mono">{mapShortcutOS(`${chord} ${typedKey}`.trim())}</span>
                </p>
                {rows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No command starts with these keys.</p>
                ) : (
                    <ul className="grid gap-1 sm:grid-cols-2">
                        {rows.map((row) => (
                            <li key={row.key}>
                                <button
                                    type="button"
                                    tabIndex={-1}
                                    onClick={() => onRow(row)}
                                    className={css(
                                        "flex w-full items-center gap-3 rounded px-2 py-1 text-left text-sm hover:bg-muted/60",
                                        row.more && "text-muted-foreground",
                                    )}
                                >
                                    <kbd className="min-w-6 rounded border border-border px-1.5 text-center font-mono text-xs">
                                        {row.key}
                                    </kbd>
                                    <span className="min-w-0 truncate">{row.label}</span>
                                    {row.more ? <span aria-hidden="true">…</span> : null}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
