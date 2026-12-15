import { type EditorLayout, pruneEditorLayout } from "@/lib/editor-tab-drag";

/** What of a split is kept between sessions: the notes in each split, the layout and the split that was active. */
export type StoredPane = Readonly<{ id: string; noteId: string; noteIds?: ReadonlyArray<string> }>;
export type StoredPaneState = Readonly<{
    rootNoteId: string;
    activePaneId: string;
    panes: ReadonlyArray<StoredPane>;
    layout?: EditorLayout;
}>;

export const MAX_EDITOR_PANES = 4;

const storageKey = (workspace: string): string => `writeme:editor-splits:${workspace}`;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isText = (value: unknown): value is string => typeof value === "string" && value.length > 0;

function parsePane(value: unknown): StoredPane | null {
    if (!isRecord(value) || !isText(value.id) || !isText(value.noteId)) {return null;}
    const noteIds = Array.isArray(value.noteIds) ? value.noteIds.filter(isText) : undefined;
    return { id: value.id, noteId: value.noteId, ...(noteIds ? { noteIds } : {}) };
}

function parseLayout(value: unknown): EditorLayout | undefined {
    if (!isRecord(value) || !isText(value.id)) {return undefined;}
    if (value.type === "pane") {return { type: "pane", id: value.id };}
    if (value.type !== "split" || !Array.isArray(value.children)) {return undefined;}
    if (value.orientation !== "horizontal" && value.orientation !== "vertical") {return undefined;}
    const children = value.children.map(parseLayout);
    if (children.some((child) => child === undefined)) {return undefined;}
    return { type: "split", id: value.id, orientation: value.orientation, children: children as Array<EditorLayout> };
}

function parseState(value: unknown): StoredPaneState | null {
    if (!isRecord(value) || !isText(value.rootNoteId) || !isText(value.activePaneId) || !Array.isArray(value.panes)) {
        return null;
    }
    const panes = value.panes.map(parsePane);
    if (panes.some((pane) => pane === null)) {return null;}
    const layout = parseLayout(value.layout);
    return {
        rootNoteId: value.rootNoteId,
        activePaneId: value.activePaneId,
        panes: panes as Array<StoredPane>,
        ...(layout ? { layout } : {}),
    };
}

/**
 * The splits as they were, without the notes that no longer exist. A split with no note left goes, and so does the
 * layout around it. Returns null when nothing is left to show, or when the note the splits belong to is gone.
 */
export function restorePaneState(state: StoredPaneState, exists: (noteId: string) => boolean): StoredPaneState | null {
    if (!exists(state.rootNoteId)) {return null;}
    const panes = state.panes
        .flatMap((pane): Array<StoredPane> => {
            const noteIds = [...new Set(pane.noteIds ?? [pane.noteId])].filter(exists);
            if (noteIds.length === 0) {return [];}
            return [{ id: pane.id, noteId: noteIds.includes(pane.noteId) ? pane.noteId : noteIds[0]!, noteIds }];
        })
        .slice(0, MAX_EDITOR_PANES);
    if (panes.length === 0) {return null;}
    const ids = new Set(panes.map((pane) => pane.id));
    const layout = state.layout ? pruneEditorLayout(state.layout, ids) : null;
    return {
        rootNoteId: state.rootNoteId,
        activePaneId: ids.has(state.activePaneId) ? state.activePaneId : panes[0]!.id,
        panes,
        ...(layout ? { layout } : {}),
    };
}

export function readStoredPaneStates(workspace: string, storage: Storage = localStorage): Record<string, StoredPaneState> {
    try {
        const raw = storage.getItem(storageKey(workspace));
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        if (!isRecord(parsed)) {return {};}
        const result: Record<string, StoredPaneState> = {};
        for (const [rootNoteId, value] of Object.entries(parsed)) {
            const state = parseState(value);
            if (state && state.rootNoteId === rootNoteId) {result[rootNoteId] = state;}
        }
        return result;
    } catch {
        return {};
    }
}

/** Keeps the splits of one note, or forgets them when `state` is null. A full or blocked storage loses only the saving. */
export function writeStoredPaneState(
    workspace: string,
    rootNoteId: string,
    state: StoredPaneState | null,
    storage: Storage = localStorage,
): void {
    try {
        const all = readStoredPaneStates(workspace, storage);
        if (state) {all[rootNoteId] = state;}
        else {delete all[rootNoteId];}
        storage.setItem(storageKey(workspace), JSON.stringify(all));
    } catch {
        // The splits stay on screen; they are just not kept.
    }
}
