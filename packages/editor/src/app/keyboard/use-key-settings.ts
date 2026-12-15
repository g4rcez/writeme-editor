import { useSyncExternalStore } from "react";
import { SettingsService } from "@/store/settings";
import { DEFAULT_SEQUENCE_CHORD, type KeyOverrides } from "./key-bindings";

const subscribe = (listener: () => void): (() => void) => {
    window.addEventListener("writeme-settings-changed", listener);
    return () => window.removeEventListener("writeme-settings-changed", listener);
};

const EMPTY_OVERRIDES: KeyOverrides = {};
let cachedSource: KeyOverrides | undefined;
let cachedSnapshot: KeyOverrides = EMPTY_OVERRIDES;

// The settings service returns a new copy of the settings on every read; keep the same object while the data is the same.
function snapshotOverrides(): KeyOverrides {
    const source = SettingsService.load().keyOverrides;
    const next = source ?? EMPTY_OVERRIDES;
    if (cachedSource === undefined || JSON.stringify(next) !== JSON.stringify(cachedSource)) {
        cachedSource = next;
        cachedSnapshot = next;
    }
    return cachedSnapshot;
}

export const currentKeyOverrides = (): KeyOverrides => snapshotOverrides();

/** The keys the user changed, updated when the settings change. */
export function useKeyOverrides(): KeyOverrides {
    return useSyncExternalStore(subscribe, snapshotOverrides, () => EMPTY_OVERRIDES);
}

const chordSnapshot = (): string => SettingsService.load().sequenceChord ?? DEFAULT_SEQUENCE_CHORD;

/** The key that starts a key sequence. */
export function useSequenceChord(): string {
    return useSyncExternalStore(subscribe, chordSnapshot, () => DEFAULT_SEQUENCE_CHORD);
}
