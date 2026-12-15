import { createZustandCompatStore } from "@/store/zustand-compat";

type SequenceState = { active: boolean; keys: ReadonlyArray<string> };

/** The key sequence being typed, for the status line and the key hints. */
export const useSequenceStore = createZustandCompatStore(
    { active: false, keys: [] },
    (get: { state: () => SequenceState }) => ({
        start: () => ({ active: true, keys: [] }),
        setKeys: (keys: ReadonlyArray<string>) => ({ active: true, keys }),
        reset: () => (get.state().active ? { active: false, keys: [] } : undefined),
    }),
);

export const sequenceDispatch = useSequenceStore.dispatchers;
