import { beforeEach, describe, expect, it, vi } from "vitest";
import { repositories, useGlobalStore } from "./global.store";
import { isNoteStub, Note, toNoteStub } from "./note";

vi.mock("./repositories", () => ({
    repositories: {
        tabs: { getAll: vi.fn(), save: vi.fn(), delete: vi.fn(), updateOrder: vi.fn() },
        notes: { update: vi.fn(), save: vi.fn(), getOne: vi.fn() },
    },
}));

const at = (day: number) => new Date(Date.UTC(2026, 0, day));
const full = (content: string, day = 1, id = "a") =>
    Note.parse({ id, title: id, content, filePath: `/notes/${id}.md`, updatedAt: at(day) });
const stub = (day = 1, id = "a") => toNoteStub(full("", day, id));

const state = () => useGlobalStore.getState();
const dispatch = useGlobalStore.dispatchers;

describe("global store with stubs", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(repositories.notes.getOne).mockResolvedValue(full("from storage"));
        useGlobalStore.dispatchers.setNote(null);
        dispatch.notes([]);
    });

    it("takes content that was just loaded, even for an older timestamp", () => {
        dispatch.notes([stub(2)]);
        dispatch.notes([full("loaded", 1)]);

        expect(state().notes[0]!.content).toBe("loaded");
    });

    it("keeps loaded content when a refresh brings an unchanged stub", () => {
        dispatch.notes([full("loaded")]);
        dispatch.notes([stub()]);

        expect(state().notes[0]!.content).toBe("loaded");
    });

    it("drops loaded content when a refresh brings a newer stub", () => {
        dispatch.notes([full("old", 1)]);
        dispatch.notes([stub(2)]);

        expect(isNoteStub(state().notes[0])).toBe(true);
    });

    it("reads a stub from storage before opening it", async () => {
        dispatch.notes([stub()]);

        dispatch.setNote(stub());

        expect(state().note).toBeNull();
        await vi.waitFor(() => expect(state().note?.content).toBe("from storage"));
    });

    it("selects a listed stub by reading it", async () => {
        dispatch.notes([stub()]);

        await dispatch.selectNoteById("a");

        expect(state().note?.content).toBe("from storage");
    });

    it.each(["setNote", "syncNoteState", "syncNoteFromRepository"] as const)(
        "%s with a stub of the open note keeps its content",
        (action) => {
            dispatch.setNote(full("being edited"));
            const renamed = stub();
            renamed.title = "renamed";

            dispatch[action](renamed);

            expect(state().note).toMatchObject({ title: "renamed", content: "being edited" });
            expect(isNoteStub(state().note)).toBe(false);
        },
    );

    it("does not replace the open note with a stub of another one", () => {
        dispatch.setNote(full("open"));
        dispatch.notes([full("open"), stub(1, "b")]);

        dispatch.syncNoteState(stub(1, "b"));

        expect(state().note?.id).toBe("a");
        expect(repositories.notes.getOne).not.toHaveBeenCalled();
    });
});
