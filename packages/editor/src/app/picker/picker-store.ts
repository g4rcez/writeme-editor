import { createZustandCompatStore } from "@/store/zustand-compat";
import { DEFAULT_LINE_SEARCH_OPTIONS, type LineSearchOptions } from "@/lib/line-search";
import type { PickerSourceId } from "./types";

type LastSearch = { source: PickerSourceId; query: string };
type PickerState = {
    open: boolean;
    source: PickerSourceId;
    query: string;
    last: LastSearch | null;
    textOptions: LineSearchOptions;
};

const initialState: PickerState = {
    open: false,
    source: "notes",
    query: "",
    last: null,
    textOptions: DEFAULT_LINE_SEARCH_OPTIONS,
};

export const usePickerStore = createZustandCompatStore(
    initialState,
    (get: { state: () => PickerState }) => ({
        open: (source: PickerSourceId, query = "") => ({ open: true, source, query }),
        /** Opens the source, or closes the picker when that source is the one showing. */
        toggle: (source: PickerSourceId) => {
            const state = get.state();
            if (state.open && state.source === source) {
                return { open: false, last: { source: state.source, query: state.query } };
            }
            return { open: true, source, query: state.open ? state.query : "" };
        },
        setSource: (source: PickerSourceId) => ({ source }),
        toggleTextOption: (option: keyof LineSearchOptions) => ({
            textOptions: { ...get.state().textOptions, [option]: !get.state().textOptions[option] },
        }),
        setQuery: (query: string) => ({ query }),
        close: () => {
            const state = get.state();
            if (!state.open) {return undefined;}
            return { open: false, last: { source: state.source, query: state.query } };
        },
        /** Opens the picker where the last search left it. */
        resume: () => {
            const { last } = get.state();
            return { open: true, source: last?.source ?? "notes", query: last?.query ?? "" };
        },
    }),
);

export const pickerDispatch = usePickerStore.dispatchers;
