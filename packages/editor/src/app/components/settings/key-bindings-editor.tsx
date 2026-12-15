import { Button, Input } from "@g4rcez/components";
import { type ChangeEvent, type JSX, type KeyboardEvent, useMemo, useState } from "react";
import { KeyRecorder } from "@/app/components/key-recorder";
import type { AppCommand } from "@/app/keyboard/command-types";
import {
    DEFAULT_SEQUENCE_CHORD,
    effectiveSequence,
    effectiveShortcuts,
    findKeyConflicts,
    type KeyOverride,
    type KeyOverrides,
    splitSequence,
    validateSequence,
} from "@/app/keyboard/key-bindings";
import { availableAppCommands, commandTitle } from "@/app/keyboard/registry";
import { useKeyOverrides, useSequenceChord } from "@/app/keyboard/use-key-settings";
import { SettingsService } from "@/store/settings";
import { mapShortcutOS } from "@/app/elements/shortcut-items";

const sameKeys = (left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean =>
    left.length === right.length && left.every((key, index) => key.toLowerCase() === right[index]?.toLowerCase());

/** An override that says what the command already has is not an override. */
function withoutDefaults(command: AppCommand, override: KeyOverride): KeyOverride | null {
    const shortcuts =
        override.shortcuts && !sameKeys(override.shortcuts, command.shortcuts ?? []) ? override.shortcuts : undefined;
    const sequence =
        override.sequence !== undefined && override.sequence !== (command.sequence ?? null)
            ? override.sequence
            : undefined;
    return shortcuts === undefined && sequence === undefined ? null : { shortcuts, sequence };
}

function mergedOverrides(
    overrides: KeyOverrides,
    command: AppCommand,
    patch: KeyOverride | null,
): KeyOverrides {
    const { [command.id]: _previous, ...rest } = overrides;
    if (patch === null) {return rest;}
    const next = withoutDefaults(command, { ...overrides[command.id], ...patch });
    if (next === null) {return rest;}
    return { ...rest, [command.id]: JSON.parse(JSON.stringify(next)) as KeyOverride };
}

const reportError = (error: unknown): void => console.error("Could not save the keys:", error);

function CommandKeys({
    command,
    commands,
    overrides,
}: {
    command: AppCommand;
    commands: ReadonlyArray<AppCommand>;
    overrides: KeyOverrides;
}): JSX.Element {
    const [message, setMessage] = useState<string | null>(null);
    const shortcut = effectiveShortcuts(command, overrides)[0] ?? null;
    const sequence = effectiveSequence(command, overrides) ?? "";
    const [draft, setDraft] = useState(sequence);
    const [editedFrom, setEditedFrom] = useState(sequence);
    if (editedFrom !== sequence) {
        setEditedFrom(sequence);
        setDraft(sequence);
    }
    const title = commandTitle(command);
    const isChanged = overrides[command.id] !== undefined;

    const save = (patch: KeyOverride | null): void => {
        SettingsService.save({ keyOverrides: mergedOverrides(overrides, command, patch) }).catch(reportError);
    };
    const conflictMessage = (conflicts: ReadonlyArray<AppCommand>): string =>
        `Already used by ${conflicts.map(commandTitle).join(", ")}.`;

    const onShortcut = (hotkey: string): void => {
        const conflicts = findKeyConflicts(commands, overrides, command.id, { shortcut: hotkey });
        if (conflicts.length > 0) {
            setMessage(conflictMessage(conflicts));
            return;
        }
        setMessage(null);
        save({ shortcuts: [hotkey] });
    };
    const onSequence = (): void => {
        const text = splitSequence(draft).join(" ");
        if (text === sequence) {
            setMessage(null);
            return;
        }
        const invalid = validateSequence(text);
        if (invalid) {
            setMessage(invalid);
            return;
        }
        const conflicts = findKeyConflicts(commands, overrides, command.id, { sequence: text });
        if (conflicts.length > 0) {
            setMessage(conflictMessage(conflicts));
            return;
        }
        setMessage(null);
        save({ sequence: text === "" ? null : text });
    };
    const onSequenceKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
        if (event.key === "Enter") {
            event.preventDefault();
            onSequence();
        }
        if (event.key === "Escape") {
            setDraft(sequence);
            setMessage(null);
        }
    };

    return (
        <li className="grid gap-x-4 gap-y-2 border-b border-border py-3 last:border-b-0 md:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
                <span className="text-sm font-medium text-foreground">{title}</span>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">{command.description}</p>
                {message ? (
                    <p role="alert" className="mt-1 text-sm text-danger">
                        {message}
                    </p>
                ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <KeyRecorder value={shortcut} label={`Shortcut for ${title}`} onChange={onShortcut} />
                {shortcut ? (
                    <Button
                        size="small"
                        theme="ghost-muted"
                        aria-label={`Clear the shortcut of ${title}`}
                        onClick={() => save({ shortcuts: [] })}
                    >
                        Clear
                    </Button>
                ) : null}
                <input
                    value={draft}
                    onBlur={onSequence}
                    placeholder="Sequence"
                    aria-label={`Sequence for ${title}`}
                    onKeyDown={onSequenceKeyDown}
                    onChange={(event: ChangeEvent<HTMLInputElement>) => setDraft(event.target.value)}
                    className="w-24 rounded border border-border bg-transparent px-2 py-1.5 font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
                {isChanged ? (
                    <Button
                        size="small"
                        theme="ghost-muted"
                        aria-label={`Reset the keys of ${title}`}
                        onClick={() => {
                            setMessage(null);
                            save(null);
                        }}
                    >
                        Reset
                    </Button>
                ) : null}
            </div>
        </li>
    );
}

/** Every command with its shortcut and its key sequence, both of which can be changed. */
export function KeyBindingsEditor(): JSX.Element {
    const overrides = useKeyOverrides();
    const chord = useSequenceChord();
    const [query, setQuery] = useState("");
    const [chordMessage, setChordMessage] = useState<string | null>(null);
    const commands = useMemo(() => availableAppCommands().filter((command) => !command.id.startsWith("tabs.go-")), []);
    const shown = useMemo(() => {
        const wanted = query.trim().toLowerCase();
        if (!wanted) {return commands;}
        return commands.filter((command) =>
            [command.title, command.description, command.id].some((text) => text.toLowerCase().includes(wanted)),
        );
    }, [commands, query]);

    const onChord = (hotkey: string): void => {
        const conflicts = commands.filter((command) =>
            effectiveShortcuts(command, overrides).some((shortcut) => shortcut.toLowerCase() === hotkey.toLowerCase()),
        );
        if (conflicts.length > 0) {
            setChordMessage(`Already used by ${conflicts.map(commandTitle).join(", ")}.`);
            return;
        }
        setChordMessage(null);
        SettingsService.save({ sequenceChord: hotkey }).catch(reportError);
    };
    const onResetAll = (): void => {
        setChordMessage(null);
        SettingsService.save({ keyOverrides: {}, sequenceChord: DEFAULT_SEQUENCE_CHORD }).catch(reportError);
    };

    return (
        <section className="mt-8" aria-labelledby="key-bindings-heading">
            <div className="mb-4 max-w-2xl">
                <h2 id="key-bindings-heading" className="text-sm font-semibold text-foreground">
                    Keys
                </h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Press <kbd className="font-mono">{mapShortcutOS(chord)}</kbd>, then the sequence, to run a command
                    without a shortcut. A shortcut needs Ctrl or Cmd, Alt, or is a function key. A sequence is up to
                    four keys, such as <kbd className="font-mono">f r</kbd>.
                </p>
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-3">
                <span className="text-sm text-foreground">Key that starts a sequence</span>
                <KeyRecorder value={chord} label="Key that starts a sequence" onChange={onChord} />
                <Button size="small" theme="ghost-muted" onClick={onResetAll}>
                    Reset all keys
                </Button>
                {chordMessage ? (
                    <p role="alert" className="text-sm text-danger">
                        {chordMessage}
                    </p>
                ) : null}
            </div>
            <Input
                hiddenLabel
                value={query}
                title="Search commands"
                placeholder="Search commands…"
                onChange={(event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)}
            />
            <ul aria-label="Command keys" className="mt-2">
                {shown.map((command) => (
                    <CommandKeys key={command.id} command={command} commands={commands} overrides={overrides} />
                ))}
            </ul>
            {shown.length === 0 ? <p className="py-4 text-sm text-muted-foreground">No command matches.</p> : null}
        </section>
    );
}
