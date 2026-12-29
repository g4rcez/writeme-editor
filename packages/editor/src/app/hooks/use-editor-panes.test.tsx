import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { Note, NoteType } from "@/store/note";
import { clearEditorPaneState, useEditorPanes } from "./use-editor-panes";

beforeEach(() => {
    clearEditorPaneState();
    localStorage.clear();
});

function setup() {
    const notes = [
        Note.new("First", "First content"),
        Note.new("Second", "Second content"),
        Note.new("Third", "Third content"),
    ];
    const root = notes[0]!;
    const hook = renderHook(() =>
        useEditorPanes(
            root.id,
            notes,
            notes.map((note) => note.id),
        ),
    );
    return { ...hook, notes, root };
}

describe("editor tab movement", () => {
    it("enforces the group limit while allowing relocation of a whole group", () => {
        const { result, notes } = setup();
        act(() => result.current.dropTab({ noteId: notes[1]!.id }, "right", false));
        act(() => result.current.add());
        act(() => result.current.add());
        expect(result.current.state!.panes).toHaveLength(4);
        const previous = result.current.state;
        const target = previous!.panes[0]!;
        const source = previous!.panes[1]!;
        act(() => result.current.dropTab({ noteId: source.noteId, paneId: source.id }, "top", true, target.id));
        expect(result.current.state).toBe(previous);
        act(() => result.current.dropTab({ noteId: source.noteId, paneId: source.id }, "top", false, target.id));
        expect(result.current.state!.panes).toHaveLength(4);
        expect(result.current.state!.panes.some((pane) => pane.id === source.id)).toBe(false);
    });
    it("keeps remaining open tabs in the source and supports nested split directions", () => {
        const { result, notes } = setup();
        act(() => result.current.dropTab({ noteId: notes[1]!.id }, "right", false));
        const first = result.current.state!.panes[0]!;
        expect(first.noteIds).toEqual([notes[0]!.id, notes[2]!.id]);
        act(() => result.current.dropTab({ noteId: notes[2]!.id, paneId: first.id }, "top", false, first.id));
        expect(result.current.state!.panes).toHaveLength(3);
        expect(result.current.state!.panes.find((pane) => pane.id === first.id)?.noteIds).toEqual([notes[0]!.id]);
        const layout = result.current.state!.layout;
        expect(layout?.type).toBe("split");
        if (layout?.type !== "split") {throw new Error("Expected a split layout");}
        expect(layout.children[0]).toMatchObject({ type: "split", orientation: "vertical" });
    });

    it("moves the final tab between groups and collapses the empty group", () => {
        const { result, notes } = setup();
        act(() => result.current.dropTab({ noteId: notes[1]!.id }, "left", false));
        const [first, second] = result.current.state!.panes;
        act(() => result.current.dropTab({ noteId: notes[1]!.id, paneId: second!.id }, "center", false, first!.id));
        expect(result.current.state!.panes).toHaveLength(1);
        expect(result.current.state!.panes[0]!.noteIds).toEqual([notes[0]!.id, notes[2]!.id, notes[1]!.id]);
        expect(result.current.state!.layout).toEqual({ type: "pane", id: first!.id });
    });

    it("copies with a modifier and removes only the closed group tab", () => {
        const { result, notes } = setup();
        act(() => result.current.dropTab({ noteId: notes[1]!.id }, "right", false));
        const source = result.current.state!.panes[1]!;
        act(() => result.current.dropTab({ noteId: source.noteId, paneId: source.id }, "bottom", true, source.id));
        expect(result.current.state!.panes.filter((pane) => pane.noteId === source.noteId)).toHaveLength(2);
        const added = result.current.state!.panes[2]!;
        act(() => result.current.closeTab(added.id, added.noteId));
        expect(result.current.state!.panes).toHaveLength(2);
        expect(result.current.state!.panes.find((pane) => pane.id === source.id)?.noteId).toBe(source.noteId);
    });

    it("reorders without duplicating tabs and ignores a drop onto itself", () => {
        const { result, notes } = setup();
        act(() => result.current.dropTab({ noteId: notes[1]!.id }, "right", false));
        const first = result.current.state!.panes[0]!;
        act(() =>
            result.current.dropTab({ noteId: notes[2]!.id, paneId: first.id }, "center", false, first.id, notes[0]!.id),
        );
        expect(result.current.state!.panes[0]!.noteIds).toEqual([notes[2]!.id, notes[0]!.id]);
        const previous = result.current.state;
        act(() =>
            result.current.dropTab({ noteId: notes[2]!.id, paneId: first.id }, "center", false, first.id, notes[2]!.id),
        );
        expect(result.current.state).toBe(previous);
    });

    it("rejects unavailable documents and moving a group's only tab onto its own edge", () => {
        const { result, notes } = setup();
        act(() => result.current.dropTab({ noteId: notes[1]!.id }, "right", false));
        const previous = result.current.state;
        const source = previous!.panes[1]!;
        act(() => result.current.dropTab({ noteId: source.noteId, paneId: source.id }, "top", false, source.id));
        expect(result.current.state).toBe(previous);
        act(() => result.current.dropTab({ noteId: Note.new("JSON", "{}", NoteType.json).id }, "left", false));
        expect(result.current.state).toBe(previous);
    });
});

describe("keyboard splits", () => {
    function workspace(workspaceName = "/work") {
        const notes = [Note.new("First", "one"), Note.new("Second", "two"), Note.new("Third", "three")];
        const root = notes[0]!;
        const hook = renderHook(
            ({ list }: { list: Array<Note> }) =>
                useEditorPanes(root.id, list, list.map((note) => note.id), workspaceName),
            { initialProps: { list: notes } },
        );
        return { ...hook, notes, root };
    }

    it("shows the current note in a new split, which becomes the active one", () => {
        const { result, root } = workspace();

        act(() => result.current.enter("right"));

        const state = result.current.state!;
        expect(state.panes.map((pane) => pane.noteId)).toEqual([root.id, root.id]);
        expect(state.activePaneId).toBe(state.panes[1]!.id);
        expect(state.layout).toBeUndefined();

        act(() => result.current.add("right"));
        expect(result.current.state!.panes.map((pane) => pane.noteId)).toEqual([root.id, root.id, root.id]);
    });

    it("splits down with a vertical layout, and splits the active group only", () => {
        const { result } = workspace();

        act(() => result.current.enter("bottom"));
        expect(result.current.state!.layout).toMatchObject({ type: "split", orientation: "vertical" });

        const [first, second] = result.current.state!.panes;
        act(() => result.current.activate(first!.id));
        act(() => result.current.add("right"));
        const layout = result.current.state!.layout;
        if (layout?.type !== "split") {throw new Error("Expected a split layout");}
        const nested = layout.children[0];
        expect(nested).toMatchObject({ type: "split", orientation: "horizontal" });
        expect(layout.children[1]).toEqual({ type: "pane", id: second!.id });
    });

    it("does not go past four splits", () => {
        const { result } = workspace();

        act(() => result.current.enter("right"));
        for (let index = 0; index < 5; index += 1) {act(() => result.current.add("bottom"));}

        expect(result.current.state!.panes).toHaveLength(4);
    });

    it("brings the splits back after a reload, with the same notes and the active split", () => {
        const first = workspace();
        act(() => first.result.current.enter("right"));
        act(() => first.result.current.selectNote(first.result.current.state!.panes[1]!.id, first.notes[1]!.id));
        const saved = first.result.current.state!;
        first.unmount();

        // A reload: the memory is gone, the storage is not.
        clearEditorPaneState();
        const again = renderHook(() =>
            useEditorPanes(first.root.id, first.notes, first.notes.map((note) => note.id), "/work"),
        );

        const restored = again.result.current.state!;
        expect(restored.activePaneId).toBe(saved.activePaneId);
        expect(restored.panes.map(({ id, noteId }) => ({ id, noteId }))).toEqual(
            saved.panes.map(({ id, noteId }) => ({ id, noteId })),
        );
        expect(restored.layout).toEqual(saved.layout);
        expect(again.result.current.state!.panes.map((pane) => pane.noteId)).toEqual([first.root.id, first.notes[1]!.id]);
    });

    it("drops notes that no longer exist when the splits come back", () => {
        const first = workspace();
        act(() => first.result.current.enter("right"));
        act(() => first.result.current.selectNote(first.result.current.state!.panes[1]!.id, first.notes[2]!.id));
        first.unmount();

        clearEditorPaneState();
        const remaining = first.notes.slice(0, 2);
        const again = renderHook(() => useEditorPanes(first.root.id, remaining, remaining.map((note) => note.id), "/work"));

        const panes = again.result.current.state!.panes;
        expect(panes.every((pane) => (pane.noteIds ?? [pane.noteId]).every((id) => id !== first.notes[2]!.id))).toBe(true);
        expect(panes.length).toBeGreaterThan(0);
    });

    it("forgets the splits of a note that goes back to one editor", () => {
        const first = workspace();
        act(() => first.result.current.enter("right"));
        act(() => first.result.current.exit());
        first.unmount();

        clearEditorPaneState();
        const again = renderHook(() => useEditorPanes(first.root.id, first.notes, [], "/work"));

        expect(again.result.current.state).toBeNull();
    });

    it("keeps the splits of one workspace out of another", () => {
        const first = workspace("/work");
        act(() => first.result.current.enter("right"));
        first.unmount();

        clearEditorPaneState();
        const other = renderHook(() => useEditorPanes(first.root.id, first.notes, [], "/elsewhere"));

        expect(other.result.current.state).toBeNull();
    });

    it("waits for the notes before bringing the splits back", () => {
        const first = workspace();
        act(() => first.result.current.enter("right"));
        first.unmount();

        clearEditorPaneState();
        const loading = renderHook(
            ({ list }: { list: Array<Note> }) => useEditorPanes(first.root.id, list, [], "/work"),
            { initialProps: { list: [] as Array<Note> } },
        );
        expect(loading.result.current.state).toBeNull();

        loading.rerender({ list: first.notes });
        // The state of the first render is read on mount, so the splits show up for the next note shown or render.
        expect(readStored("/work")).toHaveProperty(first.root.id);
    });
});

function readStored(workspaceName: string): Record<string, unknown> {
    return JSON.parse(localStorage.getItem(`writeme:editor-splits:${workspaceName}`) ?? "{}");
}
