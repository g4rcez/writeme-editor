import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OPEN_EDITOR_NOTE_EVENT } from "@/lib/editor-tab-drag";
import { Note, toNoteStub } from "@/store/note";

const mocks = vi.hoisted(() => ({
    floating: false,
    navigate: vi.fn(),
    daily: vi.fn(),
    state: { note: null as Note | null, notes: [] as Array<Note>, directory: null as string | null },
    dispatch: {
        addTab: vi.fn(),
        setNote: vi.fn(),
        note: vi.fn(),
        syncNoteFromRepository: vi.fn(),
        setCreateNoteDialog: vi.fn(),
    },
    ui: { setError: vi.fn() },
    repo: { getOne: vi.fn(), update: vi.fn() },
}));

vi.mock("@/lib/window-mode", () => ({
    get isFloatingEditorWindow() {
        return mocks.floating;
    },
}));
vi.mock("@/lib/daily-quick-note", () => ({ getExistingDailyQuickNote: mocks.daily }));
vi.mock("@/store/global.store", () => ({ globalState: () => mocks.state, globalDispatch: mocks.dispatch }));
vi.mock("@/store/ui.store", () => ({ uiDispatch: mocks.ui }));
vi.mock("@/store/repositories", () => ({ repositories: { notes: mocks.repo } }));

const { cancelPendingNoteOpen, openNote, openNoteBeside, openNotes, openTodayNote } = await import("./open-note");
const navigate = mocks.navigate as never;

describe("open-note", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.floating = false;
        mocks.state = { note: null, notes: [], directory: null };
    });

    it("follows the route of the note in the main window", async () => {
        await openNote("note-1", navigate);

        expect(mocks.navigate).toHaveBeenCalledWith("/note/note-1");
        expect(mocks.dispatch.setNote).not.toHaveBeenCalled();
    });

    describe("in the floating editor", () => {
        beforeEach(() => {
            mocks.floating = true;
        });

        it("loads the latest content of the note without saving it", async () => {
            const latest = Note.parse({ id: "note-1", title: "Stable title", content: "Latest saved content" });
            mocks.state.notes = [latest];

            await openNote("note-1", navigate);

            expect(mocks.dispatch.setNote).toHaveBeenCalledWith(latest);
            expect(mocks.dispatch.syncNoteFromRepository).toHaveBeenCalledWith(latest);
            expect(mocks.dispatch.note).not.toHaveBeenCalled();
            expect(mocks.repo.update).not.toHaveBeenCalled();
            expect(mocks.navigate).toHaveBeenCalledWith("/floating-editor");
        });

        it("reads a note that the list holds without content", async () => {
            const stub = toNoteStub({ id: "stub", title: "Stub" });
            const full = Note.parse({ id: "stub", title: "Stub", content: "Whole note" });
            mocks.state.notes = [stub];
            mocks.repo.getOne.mockResolvedValue(full);

            await openNote("stub", navigate);

            expect(mocks.repo.getOne).toHaveBeenCalledWith("stub");
            expect(mocks.dispatch.setNote).toHaveBeenCalledWith(full);
        });

        it("ignores a lookup that a newer selection replaced", async () => {
            const old = toNoteStub({ id: "old", title: "Old target" });
            const latest = Note.parse({ id: "latest", title: "Latest target", content: "Latest" });
            mocks.state.notes = [old, latest];
            let finish = (_note: Note | null): void => {};
            mocks.repo.getOne.mockReturnValueOnce(new Promise<Note | null>((resolve) => (finish = resolve)));

            const first = openNote("old", navigate);
            await openNote("latest", navigate);
            await act(async () => {
                finish(Note.parse({ id: "old", title: "Old target", content: "Old" }));
                await first;
            });

            expect(mocks.dispatch.setNote).toHaveBeenCalledTimes(1);
            expect(mocks.dispatch.setNote).toHaveBeenCalledWith(latest);
        });

        it("does not open a note that is gone, and says so", async () => {
            mocks.repo.getOne.mockResolvedValue(null);
            mocks.state.notes = [toNoteStub({ id: "gone", title: "Gone" })];

            await openNote("gone", navigate);

            expect(mocks.ui.setError).toHaveBeenCalledWith("This note is no longer available.");
            expect(mocks.navigate).not.toHaveBeenCalled();
        });

        it("drops a pending open when it is cancelled", async () => {
            mocks.state.notes = [toNoteStub({ id: "slow", title: "Slow" })];
            let finish = (_note: Note | null): void => {};
            mocks.repo.getOne.mockReturnValueOnce(new Promise<Note | null>((resolve) => (finish = resolve)));

            const pending = openNote("slow", navigate);
            cancelPendingNoteOpen();
            await act(async () => {
                finish(Note.parse({ id: "slow", title: "Slow", content: "x" }));
                await pending;
            });

            expect(mocks.dispatch.setNote).not.toHaveBeenCalled();
        });
    });

    it("opens several notes in tabs and shows the last", async () => {
        await openNotes(["a", "b", "c"], navigate);

        expect(mocks.dispatch.addTab.mock.calls.map((call) => call[0])).toEqual(["a", "b"]);
        expect(mocks.navigate).toHaveBeenCalledWith("/note/c");
        mocks.navigate.mockClear();

        await openNotes(["only"], navigate);
        expect(mocks.dispatch.addTab).toHaveBeenCalledTimes(2);
        expect(mocks.navigate).toHaveBeenCalledWith("/note/only");
        await openNotes([], navigate);
        expect(mocks.navigate).toHaveBeenCalledTimes(1);
    });

    it("leaves a note to the editor panes when they take it, and opens it otherwise", async () => {
        const take = (event: Event): void => event.preventDefault();
        window.addEventListener(OPEN_EDITOR_NOTE_EVENT, take);

        await openNoteBeside("a", navigate);
        window.removeEventListener(OPEN_EDITOR_NOTE_EVENT, take);

        expect(mocks.navigate).not.toHaveBeenCalled();
        await openNoteBeside("b", navigate);
        expect(mocks.navigate).toHaveBeenCalledWith("/note/b");
    });

    it("opens the note of today, or asks to create one", async () => {
        mocks.daily.mockResolvedValueOnce({ id: "today" });
        await openTodayNote(navigate);
        expect(mocks.navigate).toHaveBeenCalledWith("/note/today");

        mocks.daily.mockResolvedValueOnce(null);
        await openTodayNote(navigate);
        expect(mocks.dispatch.setCreateNoteDialog).toHaveBeenCalledWith({ isOpen: true, type: "quick" });

        mocks.daily.mockRejectedValueOnce(new Error("Disk is full"));
        await openTodayNote(navigate);
        expect(mocks.ui.setError).toHaveBeenCalledWith("Disk is full");
    });
});
