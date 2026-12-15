import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Note, NoteType } from "@/store/note";
import { useSidebarNotes } from "./use-sidebar-notes";

const mocks = vi.hoisted(() => ({
    state: { notes: [] as Array<Note>, directory: null },
    layout: { searchQuery: "" },
    getHashtags: vi.fn(),
}));
vi.mock("@/store/global.store", () => ({ useGlobalStore: () => [mocks.state] }));
vi.mock("@/app/contexts/layout-context", () => ({ useLayoutStore: () => [mocks.layout] }));
vi.mock("@/store/repositories", () => ({ repositories: { hashtags: { getAll: mocks.getHashtags } } }));

beforeEach(() => {
    mocks.state.notes = [];
    mocks.layout = { searchQuery: "" };
    mocks.getHashtags.mockReset().mockResolvedValue([]);
});

describe("sidebar note projections", () => {
    it("keeps current content, deduplicates notes, and does not reload tags on content changes", async () => {
        const old = Note.new("Note", "Old content");
        const latest = Note.parse({ ...old, content: "Current content", updatedAt: new Date(+old.updatedAt + 1000) });
        mocks.state.notes = [old, latest];
        const { result, rerender } = renderHook(() => useSidebarNotes());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.notes).toHaveLength(1);
        expect(result.current.notes[0]?.content).toBe("Current content");
        mocks.state.notes = [Note.parse({ ...latest, content: "Latest content" })];
        rerender();
        expect(result.current.loading).toBe(false);
        expect(result.current.notes[0]?.content).toBe("Latest content");
        expect(mocks.getHashtags).toHaveBeenCalledTimes(1);
    });

    it("lists the notes that are written text, newest first, and leaves out templates and saved articles", async () => {
        const older = Note.parse({ ...Note.new("Older", ""), createdAt: new Date(2026, 0, 1) });
        const newer = Note.parse({ ...Note.new("Newer", ""), createdAt: new Date(2026, 5, 1) });
        mocks.state.notes = [
            older,
            newer,
            Note.new("A template", "", NoteType.template),
            Note.new("Saved", "", NoteType["read-it-later"]),
        ];
        const { result } = renderHook(() => useSidebarNotes());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.notes.map((note) => note.title)).toEqual(["Newer", "Older"]);
    });

    it("narrows the list to what the filter field holds", async () => {
        mocks.state.notes = [Note.new("Harbour log", ""), Note.new("Garden plans", "")];
        mocks.layout = { searchQuery: "harb" };
        const { result } = renderHook(() => useSidebarNotes());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.notes.map((note) => note.title)).toEqual(["Harbour log"]);
    });
});
