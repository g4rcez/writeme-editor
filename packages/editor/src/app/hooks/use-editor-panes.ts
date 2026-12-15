import { uuid } from "@g4rcez/components";
import { useCallback, useState } from "react";
import {
    pruneEditorLayout,
    splitEditorLayout,
    type EditorLayout,
    type EditorTabDrag,
    type EditorDropSide,
} from "@/lib/editor-tab-drag";
import {
    MAX_EDITOR_PANES,
    readStoredPaneStates,
    restorePaneState,
    writeStoredPaneState,
} from "@/lib/editor-pane-storage";
import { NoteType, type Note } from "@/store/note";

export type EditorPane = Readonly<{
    id: string;
    noteId: string;
    noteIds?: ReadonlyArray<string>;
}>;

export type SplitSide = "right" | "bottom";

export type EditorPaneState = Readonly<{
    rootNoteId: string;
    activePaneId: string;
    panes: ReadonlyArray<EditorPane>;
    layout?: EditorLayout;
}>;

const paneStates = new Map<string, EditorPaneState>();
const hydratedWorkspaces = new Set<string>();

/**
 * Brings back the splits that were saved for a workspace, once, when its notes are known. Splits of notes that no
 * longer exist are dropped. Splits made in this session are not replaced.
 */
function hydratePaneStates(workspace: string, notes: ReadonlyArray<Note>): void {
    if (hydratedWorkspaces.has(workspace) || notes.length === 0) {return;}
    hydratedWorkspaces.add(workspace);
    const ids = new Set(notes.filter(isPaneNote).map((note) => note.id));
    for (const [rootNoteId, stored] of Object.entries(readStoredPaneStates(workspace))) {
        if (paneStates.has(rootNoteId)) {continue;}
        const restored = restorePaneState(stored, (id) => ids.has(id));
        if (restored) {paneStates.set(rootNoteId, restored);}
        else {writeStoredPaneState(workspace, rootNoteId, null);}
    }
}

function isPaneNote(note: Note): boolean {
    return (
        note.deletedAt === null &&
        note.noteType !== NoteType.json &&
        note.noteType !== NoteType.excalidraw &&
        note.noteType !== NoteType.freehand &&
        note.noteType !== NoteType.task &&
        note.noteType !== NoteType.pdf &&
        note.noteType !== NoteType["meeting-note"]
    );
}

function createPane(noteId: string): EditorPane {
    return { id: uuid(), noteId };
}

/** Two splits that both show the note. The new one is on the right, or below. */
function getInitialState(noteId: string, side: SplitSide): EditorPaneState {
    const firstPane = createPane(noteId);
    const secondPane = createPane(noteId);
    return {
        rootNoteId: noteId,
        activePaneId: secondPane.id,
        panes: [firstPane, secondPane],
        // Without a layout the splits sit side by side, or one above the other when the window is narrow.
        ...(side === "bottom"
            ? {
                  layout: {
                      type: "split" as const,
                      id: "root",
                      orientation: "vertical" as const,
                      children: [
                          { type: "pane" as const, id: firstPane.id },
                          { type: "pane" as const, id: secondPane.id },
                      ],
                  },
              }
            : {}),
    };
}

export function useEditorPanes(
    noteId: string | null,
    notes: ReadonlyArray<Note>,
    openNoteIds: ReadonlyArray<string> = [],
    workspace = "default",
) {
    hydratePaneStates(workspace, notes);
    const [state, setState] = useState<EditorPaneState | null>(() =>
        noteId ? (paneStates.get(noteId) ?? null) : null,
    );
    const stateForNote =
        noteId && state?.rootNoteId === noteId ? state : noteId ? (paneStates.get(noteId) ?? null) : null;

    const commit = useCallback(
        (next: EditorPaneState | null): void => {
            if (!noteId) {return;}
            if (next) {paneStates.set(noteId, next);}
            else {paneStates.delete(noteId);}
            writeStoredPaneState(workspace, noteId, next);
            setState(next);
        },
        [noteId, workspace],
    );

    const enter = useCallback(
        (side: SplitSide = "right"): void => {
            if (!noteId || stateForNote) {return;}
            commit(getInitialState(noteId, side));
        },
        [commit, noteId, stateForNote],
    );

    const exit = useCallback((): void => {
        commit(null);
    }, [commit]);

    const activate = useCallback(
        (paneId: string): void => {
            if (
                !stateForNote ||
                !stateForNote.panes.some((pane) => pane.id === paneId) ||
                stateForNote.activePaneId === paneId
            )
                {return;}
            commit({ ...stateForNote, activePaneId: paneId });
        },
        [commit, stateForNote],
    );

    const selectNote = useCallback(
        (paneId: string, selectedNoteId: string): void => {
            if (!stateForNote) {return;}
            const panes = stateForNote.panes.map((pane) =>
                pane.id === paneId
                    ? {
                          ...pane,
                          noteId: selectedNoteId,
                          noteIds: [...new Set([...(pane.noteIds ?? [pane.noteId]), selectedNoteId])],
                      }
                    : pane,
            );
            if (panes.every((pane, index) => pane.noteId === stateForNote.panes[index]?.noteId)) {return;}
            commit({ ...stateForNote, panes, activePaneId: paneId });
        },
        [commit, stateForNote],
    );

    /** A new split next to the active one, showing the note of the active one. */
    const add = useCallback(
        (side: SplitSide = "right"): void => {
            if (!stateForNote || stateForNote.panes.length >= MAX_EDITOR_PANES) {return;}
            const active = stateForNote.panes.find((pane) => pane.id === stateForNote.activePaneId);
            const pane = createPane(active?.noteId ?? stateForNote.rootNoteId);
            const layout =
                stateForNote.layout ??
                (side === "right"
                    ? undefined
                    : {
                          type: "split" as const,
                          id: "root",
                          orientation: "horizontal" as const,
                          children: stateForNote.panes.map((item) => ({ type: "pane" as const, id: item.id })),
                      });
            commit({
                ...stateForNote,
                panes: [...stateForNote.panes, pane],
                activePaneId: pane.id,
                layout: layout ? splitEditorLayout(layout, stateForNote.activePaneId, pane.id, side) : undefined,
            });
        },
        [commit, stateForNote],
    );

    const remove = useCallback(
        (paneId: string): void => {
            if (!stateForNote || stateForNote.panes.length <= 1) {return;}
            const index = stateForNote.panes.findIndex((pane) => pane.id === paneId);
            if (index < 0) {return;}
            const panes = stateForNote.panes.filter((pane) => pane.id !== paneId);
            const replacementPane = panes[Math.min(index, panes.length - 1)];
            if (!replacementPane) {return;}
            const activePaneId = stateForNote.activePaneId === paneId ? replacementPane.id : stateForNote.activePaneId;
            commit({
                ...stateForNote,
                panes,
                activePaneId,
                layout: stateForNote.layout
                    ? (pruneEditorLayout(stateForNote.layout, new Set(panes.map((pane) => pane.id))) ?? undefined)
                    : undefined,
            });
        },
        [commit, stateForNote],
    );

    const dropTab = (
        tab: EditorTabDrag,
        side: EditorDropSide,
        copy: boolean,
        targetPaneId?: string,
        beforeNoteId?: string,
    ): void => {
        if (!noteId || !notes.some((note) => note.id === tab.noteId && isPaneNote(note))) {return;}
        const initialIds = [...new Set([noteId, ...openNoteIds])].filter(
            (id) =>
                notes.some((note) => note.id === id && isPaneNote(note)) &&
                (copy || side === "center" || id !== tab.noteId),
        );
        const first = { ...createPane(initialIds[0] ?? noteId), noteIds: initialIds.length ? initialIds : [noteId] };
        const current: EditorPaneState = stateForNote ?? { rootNoteId: noteId, activePaneId: first.id, panes: [first] };
        const targetId = targetPaneId ?? current.activePaneId;
        const target = current.panes.find((pane) => pane.id === targetId);
        if (!target) {return;}
        const source = current.panes.find((pane) =>
            tab.paneId ? pane.id === tab.paneId : (pane.noteIds ?? [pane.noteId]).includes(tab.noteId),
        );
        const removesSource =
            source && source.id !== targetId && !copy && (source.noteIds ?? [source.noteId]).length === 1;
        if (side !== "center" && current.panes.length >= MAX_EDITOR_PANES && !removesSource) {return;}
        if (side === "center" && source?.id === targetId && beforeNoteId === tab.noteId) {return;}
        if (side !== "center" && source?.id === targetId && (source.noteIds ?? [source.noteId]).length === 1 && !copy)
            {return;}
        let panes = current.panes.map((pane) => ({ ...pane, noteIds: [...(pane.noteIds ?? [pane.noteId])] }));
        if (source && !copy) {
            panes = panes.map((pane) => {
                if (pane.id !== source.id) {return pane;}
                const noteIds = pane.noteIds.filter((id) => id !== tab.noteId);
                return {
                    ...pane,
                    noteIds,
                    noteId: pane.noteId === tab.noteId ? (noteIds[0] ?? pane.noteId) : pane.noteId,
                };
            });
        }
        let layout: EditorLayout = current.layout ?? {
            type: "split",
            id: "root",
            orientation: "horizontal",
            children: current.panes.map((pane) => ({ type: "pane", id: pane.id })),
        };
        let activePaneId = targetId;
        if (side === "center") {
            panes = panes.map((pane) => {
                if (pane.id !== targetId) {return pane;}
                const noteIds = pane.noteIds.filter((id) => id !== tab.noteId);
                const index = beforeNoteId ? noteIds.indexOf(beforeNoteId) : -1;
                noteIds.splice(index < 0 ? noteIds.length : index, 0, tab.noteId);
                return { ...pane, noteIds, noteId: tab.noteId };
            });
        } else {
            const added = { ...createPane(tab.noteId), noteIds: [tab.noteId] };
            panes.push(added);
            activePaneId = added.id;
            layout = splitEditorLayout(layout, targetId, added.id, side);
        }
        panes = panes.filter((pane) => pane.noteIds.length > 0);
        layout = pruneEditorLayout(layout, new Set(panes.map((pane) => pane.id))) ?? layout;
        commit({ ...current, panes, layout, activePaneId });
    };

    const closeTab = (paneId: string, selectedNoteId: string): void => {
        if (!stateForNote) {return;}
        const pane = stateForNote.panes.find((item) => item.id === paneId);
        if (!pane) {return;}
        const noteIds = (pane.noteIds ?? [pane.noteId]).filter((id) => id !== selectedNoteId);
        if (!noteIds.length) {
            if (stateForNote.panes.length === 1) {exit();}
            else {remove(paneId);}
            return;
        }
        commit({
            ...stateForNote,
            panes: stateForNote.panes.map((item) =>
                item.id === paneId
                    ? { ...item, noteIds, noteId: item.noteId === selectedNoteId ? noteIds[0]! : item.noteId }
                    : item,
            ),
        });
    };

    return {
        dropTab,
        closeTab,
        state: stateForNote,
        canAdd: Boolean(stateForNote && stateForNote.panes.length < MAX_EDITOR_PANES),
        enter,
        exit,
        activate,
        selectNote,
        add,
        remove,
    };
}

export function clearEditorPaneState(): void {
    paneStates.clear();
    hydratedWorkspaces.clear();
}
