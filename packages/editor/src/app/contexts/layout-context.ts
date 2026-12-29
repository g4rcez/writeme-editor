import { createZustandCompatStore } from "@/store/zustand-compat";

type LayoutState = {
    /** What was typed in the filter of the notes list or of the explorer. */
    searchQuery: string;
};

const initialState: LayoutState = { searchQuery: "" };

export const useLayoutStore = createZustandCompatStore(initialState, () => ({
    setSearch: (searchQuery: string) => ({ searchQuery }),
}));
