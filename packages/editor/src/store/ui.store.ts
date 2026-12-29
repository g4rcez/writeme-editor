import type { Toggle } from "./types";
import { createZustandCompatStore } from "./zustand-compat";

export type ContentWidth = "narrow" | "medium" | "wide";

type AlertType = "info" | "success" | "error";
export type EditorSaveStatus = "saved" | "saving" | "unsaved" | "error";

export type MediaSource = {
    src: string;
    type: "image" | "video" | "pdf";
    title?: string;
};

const revokeMediaSources = (sources: Array<MediaSource>) => {
    for (const source of sources) {
        if (source.src.startsWith("blob:")) {URL.revokeObjectURL(source.src);}
    }
};

export type MediaPreviewState = {
    open: boolean;
    sources: Array<MediaSource>;
    index: number;
};

export type UIStateAlert = {
    open: boolean;
    title?: string;
    message: string;
    type?: AlertType;
};

export type UIStatePrompt = {
    open: boolean;
    title: string;
    message?: string;
    initialValue?: string;
    placeholder?: string;
    onConfirm: (value: string) => void;
    onCancel?: () => void;
};

export type UIStateConfirm = {
    open: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    type?: "danger" | "primary";
    onConfirm: () => void;
    onCancel?: () => void;
};

type SidebarSections = { workspace: boolean; recent: boolean; files: boolean };

export type SidebarSection = keyof SidebarSections;

const DEFAULT_SIDEBAR_SECTIONS: SidebarSections = { workspace: true, recent: true, files: true };

export type UISettings = {
    contentWidth: ContentWidth;
    explorerOpen: boolean;
    sidebarSections: SidebarSections;
    error: string | null;
    alert: UIStateAlert | null;
    prompt: UIStatePrompt | null;
    confirm: UIStateConfirm | null;
    findReplace: { isOpen: boolean };
    mediaPreview: MediaPreviewState;
    tasksDialog: { isOpen: boolean };
    gitDialog: { open: boolean };
    parsingContent: boolean;
    editorSaveStatus: EditorSaveStatus;
    noteSaveStatuses: Record<string, EditorSaveStatus>;
};

const STORAGE_KEY = "WRITEME_UI_SETTINGS";

const loadPersistedState = (): Partial<UISettings> => {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return stored ? JSON.parse(stored) : {};
    } catch {
        return {};
    }
};

const persistedState = loadPersistedState();

const initialState: UISettings = {
    error: null,
    alert: persistedState.alert || null,
    prompt: persistedState.prompt || null,
    confirm: null,
    explorerOpen: persistedState.explorerOpen ?? true,
    sidebarSections: { ...DEFAULT_SIDEBAR_SECTIONS, ...persistedState.sidebarSections },
    mediaPreview: { open: false, sources: [], index: 0 },
    tasksDialog: { isOpen: false },
    gitDialog: { open: false },
    contentWidth: persistedState.contentWidth || "medium",
    findReplace: persistedState.findReplace || { isOpen: false },
    parsingContent: false,
    editorSaveStatus: "saved",
    noteSaveStatuses: {},
};

type PersistedUISettings = Pick<UISettings, "contentWidth" | "explorerOpen" | "sidebarSections">;

function getPersistedSettings(state: UISettings): PersistedUISettings {
    return {
        contentWidth: state.contentWidth,
        explorerOpen: state.explorerOpen,
        sidebarSections: state.sidebarSections,
    };
}

const sameSections = (left: SidebarSections, right: SidebarSections): boolean =>
    left.workspace === right.workspace && left.recent === right.recent && left.files === right.files;

let lastPersistedSettings = getPersistedSettings(initialState);

export const useUIStore = createZustandCompatStore(
    initialState,
    (get: { state: () => UISettings }) => ({
        setContentWidth: (width: ContentWidth) => ({ contentWidth: width }),
        toggleExplorer: () => ({ explorerOpen: !get.state().explorerOpen }),
        toggleSidebarSection: (section: SidebarSection) => {
            const sections = get.state().sidebarSections;
            return { sidebarSections: { ...sections, [section]: !sections[section] } };
        },
        setExplorerOpen: (open: Toggle<boolean>) => ({
            explorerOpen: typeof open === "function" ? open(get.state().explorerOpen) : open,
        }),
        setError: (error: string | null) => ({ error }),
        clearError: () => ({ error: null }),
        setAlert: (alert: UIStateAlert | null) => ({ alert }),
        clearAlert: () => ({ alert: null }),
        setPrompt: (prompt: UIStatePrompt | null) => ({ prompt }),
        clearPrompt: () => ({ prompt: null }),
        setConfirm: (confirm: UIStateConfirm | null) => ({ confirm }),
        clearConfirm: () => ({ confirm: null }),
        openFindReplace: () => ({ findReplace: { isOpen: true } }),
        closeFindReplace: () => ({ findReplace: { isOpen: false } }),
        toggleFindReplace: () => ({
            findReplace: { isOpen: !get.state().findReplace.isOpen },
        }),
        setMediaPreview: (state: Partial<MediaPreviewState>) => ({
            mediaPreview: { ...get.state().mediaPreview, ...state },
        }),
        openMediaPreview: (sources: Array<MediaSource>, index = 0) => {
            revokeMediaSources(get.state().mediaPreview.sources);
            return { mediaPreview: { open: true, sources, index } };
        },
        closeMediaPreview: () => {
            revokeMediaSources(get.state().mediaPreview.sources);
            return { mediaPreview: { open: false, sources: [], index: 0 } };
        },
        openTasksDialog: () => ({ tasksDialog: { isOpen: true } }),
        closeTasksDialog: () => ({ tasksDialog: { isOpen: false } }),
        openGitDialog: () => ({ gitDialog: { open: true } }),
        closeGitDialog: () => ({ gitDialog: { open: false } }),
        setParsingContent: (value: boolean) => ({ parsingContent: value }),
        setEditorSaveStatus: (editorSaveStatus: EditorSaveStatus, noteId?: string) => {
            const state = get.state();
            const noteStatusChanged = Boolean(noteId && state.noteSaveStatuses[noteId] !== editorSaveStatus);
            if (state.editorSaveStatus === editorSaveStatus && !noteStatusChanged) {return;}
            return {
                editorSaveStatus,
                ...(noteStatusChanged && noteId
                    ? { noteSaveStatuses: { ...state.noteSaveStatuses, [noteId]: editorSaveStatus } }
                    : {}),
            };
        },
    }),
    {
        interceptor: [
            (state: UISettings) => {
                const toPersist = getPersistedSettings(state);
                if (
                    toPersist.contentWidth === lastPersistedSettings.contentWidth &&
                    toPersist.explorerOpen === lastPersistedSettings.explorerOpen &&
                    sameSections(toPersist.sidebarSections, lastPersistedSettings.sidebarSections)
                ) {return;}
                localStorage.setItem(STORAGE_KEY, JSON.stringify(toPersist));
                lastPersistedSettings = toPersist;
            },
        ],
    },
);

export const uiDispatch = useUIStore.dispatchers;
