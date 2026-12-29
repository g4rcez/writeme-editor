import { beforeEach, describe, expect, it } from "vitest";
import {
    MAX_EDITOR_PANES,
    readStoredPaneStates,
    restorePaneState,
    type StoredPaneState,
    writeStoredPaneState,
} from "./editor-pane-storage";

const state: StoredPaneState = {
    rootNoteId: "a",
    activePaneId: "p2",
    panes: [
        { id: "p1", noteId: "a", noteIds: ["a", "c"] },
        { id: "p2", noteId: "b", noteIds: ["b"] },
        { id: "p3", noteId: "gone", noteIds: ["gone"] },
    ],
    layout: {
        type: "split",
        id: "root",
        orientation: "horizontal",
        children: [
            { type: "pane", id: "p1" },
            { type: "split", id: "s", orientation: "vertical", children: [{ type: "pane", id: "p2" }, { type: "pane", id: "p3" }] },
        ],
    },
};

describe("restorePaneState", () => {
    it("drops notes that no longer exist, and the splits and layout that held only them", () => {
        const restored = restorePaneState(state, (id) => ["a", "b", "c"].includes(id));

        expect(restored?.panes.map((pane) => pane.id)).toEqual(["p1", "p2"]);
        expect(restored?.layout).toEqual({
            type: "split",
            id: "root",
            orientation: "horizontal",
            children: [{ type: "pane", id: "p1" }, { type: "pane", id: "p2" }],
        });
        expect(restored?.activePaneId).toBe("p2");
    });

    it("keeps a split with the notes that are left, and shows one of them", () => {
        const restored = restorePaneState(state, (id) => ["a", "c", "b"].includes(id) && id !== "a");

        expect(restored).toBeNull();
        const keptRoot = restorePaneState({ ...state, panes: [{ id: "p1", noteId: "a", noteIds: ["x", "a", "c"] }], layout: undefined }, (id) => id !== "x" && id !== "a" ? true : id === "a");
        expect(keptRoot?.panes[0]).toEqual({ id: "p1", noteId: "a", noteIds: ["a", "c"] });
    });

    it("moves to the first split when the active one is gone", () => {
        const restored = restorePaneState({ ...state, activePaneId: "p3" }, (id) => id !== "gone");

        expect(restored?.activePaneId).toBe("p1");
    });

    it("shows the first note that is left when the note shown in a split is gone", () => {
        const restored = restorePaneState(
            { rootNoteId: "a", activePaneId: "p1", panes: [{ id: "p1", noteId: "b", noteIds: ["b", "a"] }] },
            (id) => id === "a",
        );

        expect(restored?.panes[0]).toEqual({ id: "p1", noteId: "a", noteIds: ["a"] });
    });

    it("returns nothing when no note is left, or the note the splits belong to is gone", () => {
        expect(restorePaneState(state, () => false)).toBeNull();
        expect(restorePaneState(state, (id) => id !== "a")).toBeNull();
    });

    it("keeps at most four splits", () => {
        const many: StoredPaneState = {
            rootNoteId: "n0",
            activePaneId: "p0",
            panes: Array.from({ length: 6 }, (_, index) => ({ id: `p${index}`, noteId: `n${index}` })),
        };

        expect(restorePaneState(many, () => true)?.panes).toHaveLength(MAX_EDITOR_PANES);
    });
});

describe("stored splits", () => {
    beforeEach(() => localStorage.clear());

    it("keeps the splits of each note in each workspace apart", () => {
        writeStoredPaneState("/work", "a", state);
        writeStoredPaneState("/work", "z", { ...state, rootNoteId: "z" });
        writeStoredPaneState("/other", "a", { ...state, activePaneId: "p1" });

        expect(Object.keys(readStoredPaneStates("/work")).sort()).toEqual(["a", "z"]);
        expect(readStoredPaneStates("/work").a).toEqual(state);
        expect(readStoredPaneStates("/other").a?.activePaneId).toBe("p1");
        expect(readStoredPaneStates("/nowhere")).toEqual({});
    });

    it("forgets the splits of a note that goes back to one editor", () => {
        writeStoredPaneState("/work", "a", state);
        writeStoredPaneState("/work", "a", null);

        expect(readStoredPaneStates("/work")).toEqual({});
    });

    it("ignores what is not a valid saved state", () => {
        localStorage.setItem("writeme:editor-splits:/work", "{not json");
        expect(readStoredPaneStates("/work")).toEqual({});
        localStorage.setItem(
            "writeme:editor-splits:/work",
            JSON.stringify({ a: { rootNoteId: "a", activePaneId: "p", panes: [{ id: 1 }] }, b: { rootNoteId: "other", activePaneId: "p", panes: [] }, c: 5 }),
        );
        expect(readStoredPaneStates("/work")).toEqual({});
    });

    it("does not throw when the storage refuses to write", () => {
        const refusing = { getItem: () => null, setItem: () => { throw new Error("full"); } } as unknown as Storage;

        expect(() => writeStoredPaneState("/work", "a", state, refusing)).not.toThrow();
    });
});
