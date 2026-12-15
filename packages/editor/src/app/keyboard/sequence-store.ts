import { createZustandCompatStore } from "@/store/zustand-compat";

type SequenceState = {
    active: boolean;
    keys: ReadonlyArray<string>;
    /** The key hints are showing, so the sequence waits for as long as it takes. */
    hinting: boolean;
};

const IDLE: SequenceState = { active: false, keys: [], hinting: false };

/** The key sequence being typed, for the key hints and, later, the status line. */
export const useSequenceStore = createZustandCompatStore(
    IDLE,
    (get: { state: () => SequenceState }) => ({
        start: () => ({ active: true, keys: [], hinting: false }),
        setKeys: (keys: ReadonlyArray<string>) => ({ active: true, keys, hinting: false }),
        setHinting: (hinting: boolean) => (get.state().active ? { hinting } : undefined),
        reset: () => (get.state().active ? IDLE : undefined),
    }),
);

export const sequenceDispatch = useSequenceStore.dispatchers;
