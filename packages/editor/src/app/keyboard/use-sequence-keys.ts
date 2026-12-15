import { useEffect, useMemo, useRef } from "react";
import { eventMatchesHotkey } from "@/lib/hotkeys";
import { sequenceEntries, sequenceKeyOf, type SequenceEntry } from "./key-bindings";
import { availableAppCommands, findCommand } from "./registry";
import { stepSequence } from "./sequence-resolver";
import { sequenceDispatch, useSequenceStore } from "./sequence-store";
import { useCommandContext } from "./use-command-context";
import { useKeyOverrides, useSequenceChord } from "./use-key-settings";

/** Gives up on a sequence that nobody finishes, unless the key hints are showing. */
export const SEQUENCE_TIMEOUT_MS = 5000;

const CODE_OF_PUNCTUATION: Record<string, string> = {
    ";": "Semicolon",
    ",": "Comma",
    ".": "Period",
    "/": "Slash",
    "'": "Quote",
    "`": "Backquote",
    "[": "BracketLeft",
    "]": "BracketRight",
    "\\": "Backslash",
    "-": "Minus",
    "=": "Equal",
};

/** The chord by what it types, or by the physical key, so a layout that needs another key for `;` still works. */
export function matchesChord(event: KeyboardEvent, chord: string): boolean {
    if (eventMatchesHotkey(event, chord)) {return true;}
    const key = chord.split("+").at(-1) ?? "";
    const code = CODE_OF_PUNCTUATION[key];
    if (code === undefined || event.code !== code) {return false;}
    const { altKey, ctrlKey, metaKey, shiftKey } = event;
    return eventMatchesHotkey({ altKey, ctrlKey, metaKey, shiftKey, code: event.code, key }, chord);
}

/**
 * Key sequences: the chord starts one, then each key narrows it down until a command runs. While one is active every
 * key belongs to it, so nothing reaches the note, a dialog or a terminal.
 */
export function useSequenceKeys(): void {
    const context = useCommandContext();
    const contextRef = useRef(context);
    contextRef.current = context;
    const overrides = useKeyOverrides();
    const chord = useSequenceChord();
    const entries = useMemo(() => sequenceEntries(availableAppCommands(), overrides), [overrides]);
    const entriesRef = useRef<ReadonlyArray<SequenceEntry>>(entries);
    entriesRef.current = entries;

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        // The store holds the sequence, so the key hints can end it or add a key too.
        const state = () => useSequenceStore.getState();

        const end = (): void => {
            clearTimeout(timer);
            sequenceDispatch.reset();
        };
        const arm = (): void => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                if (state().hinting) {arm();}
                else {end();}
            }, SEQUENCE_TIMEOUT_MS);
        };
        const swallow = (event: KeyboardEvent): void => {
            event.preventDefault();
            event.stopImmediatePropagation();
        };

        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.isComposing || event.key === "Process") {return;}
            if (!state().active) {
                if (event.repeat || !matchesChord(event, chord)) {return;}
                swallow(event);
                sequenceDispatch.start();
                arm();
                return;
            }
            if (matchesChord(event, chord)) {
                swallow(event);
                end();
                return;
            }
            const key = sequenceKeyOf(event);
            if (key === null) {
                // A modifier alone waits for the next key. Any other shortcut ends the sequence and still runs.
                if (!["Shift", "Control", "Alt", "Meta", "CapsLock", "AltGraph"].includes(event.key)) {end();}
                return;
            }
            swallow(event);
            if (event.repeat) {return;}
            const typed = state().keys;
            if (key === "Escape") {
                end();
                return;
            }
            if (key === "Backspace") {
                if (typed.length === 0) {
                    end();
                    return;
                }
                sequenceDispatch.setKeys(typed.slice(0, -1));
                arm();
                return;
            }
            const step = stepSequence(entriesRef.current, typed, key);
            if (step.kind === "pending") {
                sequenceDispatch.setKeys(step.keys);
                arm();
                return;
            }
            end();
            if (step.kind !== "match") {return;}
            const command = findCommand(step.commandId);
            if (!command || (command.when && !command.when(contextRef.current))) {return;}
            void command.run(contextRef.current);
        };
        // A click on the key hints belongs to them. Any other click ends the sequence.
        const onPointerDown = (event: PointerEvent): void => {
            if (event.target instanceof Element && event.target.closest("[data-key-hints]")) {return;}
            end();
        };

        window.addEventListener("keydown", onKeyDown, true);
        window.addEventListener("pointerdown", onPointerDown, true);
        return () => {
            window.removeEventListener("keydown", onKeyDown, true);
            window.removeEventListener("pointerdown", onPointerDown, true);
            end();
        };
    }, [chord]);
}
