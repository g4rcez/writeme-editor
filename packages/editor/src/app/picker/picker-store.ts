import { createZustandCompatStore } from "@/store/zustand-compat";
import { DEFAULT_LINE_SEARCH_OPTIONS, type LineSearchOptions } from "@/lib/line-search";
import type { PickerScope, PickerSourceId } from "./types";

type LastSearch = { source: PickerSourceId; query: string };
type PickerState = {
    open: boolean;
    source: PickerSourceId;
    query: string;
    last: LastSearch | null;
    textOptions: LineSearchOptions;
    /** The list inside a source that is open, such as the notes of a tag. */
    scope: PickerScope | null;
    /** Goes up when something that a source loaded has changed, so it loads again. */
    refresh: number;
};

const initialState: PickerState = {
    open: false,
    source: "notes",
    query: "",
    last: null,
    textOptions: DEFAULT_LINE_SEARCH_OPTIONS,
    scope: null,
    refresh: 0,
};

export const usePickerStore = createZustandCompatStore(
    initialState,
    (get: { state: () => PickerState }) => ({
        open: (source: PickerSourceId, query = "", scope: PickerScope | null = null) => ({
            open: true,
            source,
            query,
            scope,
        }),
        /** Opens the source, or closes the picker when that source is the one showing. */
        toggle: (source: PickerSourceId) => {
            const state = get.state();
            if (state.open && state.source === source) {
                return { open: false, last: { source: state.source, query: state.query } };
            }
            return { open: true, source, query: state.open ? state.query : "", scope: null };
        },
        setSource: (source: PickerSourceId) => ({ source, scope: null }),
        enterScope: (scope: PickerScope) => ({ scope, query: "" }),
        leaveScope: () => ({ scope: null, query: "" }),
        /** Makes sources that load data load it again. */
        reload: () => ({ refresh: get.state().refresh + 1 }),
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
