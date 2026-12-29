import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CommandContext } from "./command-types";

const mocks = vi.hoisted(() => ({
    navigate: vi.fn(),
    state: { note: null as unknown, notes: [] as Array<unknown>, theme: "dark", directory: null as string | null },
    dispatch: {
        setCreateNoteDialog: vi.fn(),
        addTerminalTab: vi.fn(),
        help: vi.fn(),
        updateNoteContent: vi.fn(),
        updateNoteTitle: vi.fn(),
        readItLaterDialog: vi.fn(),
        syncNoteFromRepository: vi.fn(),
    },
    ui: { setPrompt: vi.fn(), setSidebarOpen: vi.fn(), setError: vi.fn(), openTasksDialog: vi.fn() },
    addFrontmatter: vi.fn(),
    toggleSidebar: vi.fn(),
}));

vi.mock("@g4rcez/components", () => ({ uuid: vi.fn(() => "terminal-session-id") }));
vi.mock("@/store/global.store", () => ({
    globalDispatch: mocks.dispatch,
    globalState: () => mocks.state,
    useGlobalStore: () => [{ tabs: [], activeTabId: null, terminalSessions: [] }, mocks.dispatch],
}));
vi.mock("@/store/ui.store", () => ({ uiDispatch: mocks.ui }));
vi.mock("@/app/contexts/layout-context", () => ({ useLayoutStore: { dispatchers: { setActivity: vi.fn() } } }));
vi.mock("@/app/editor-global-ref", () => ({
    editorActionsGlobalRef: { current: { addFrontmatter: mocks.addFrontmatter } },
    editorGlobalRef: { current: null },
    editorSearchGlobalRef: { current: null },
}));
vi.mock("@/app/notification-ref", () => ({ notificationRef: { current: null } }));
vi.mock("@/lib/is-electron", () => ({ isElectron: vi.fn(() => true) }));
vi.mock("@/lib/print-document", () => ({ printDocument: vi.fn() }));
vi.mock("@/store/repositories", () => ({
    repositories: { notes: { getOne: vi.fn(), getAll: vi.fn(), save: vi.fn(), update: vi.fn() } },
}));
vi.mock("@/lib/window-mode", () => ({ isFloatingEditorWindow: false }));

const { commandTitle, findCommand } = await import("./registry");
const { Note } = await import("@/store/note");
const { repositories } = await import("@/store/repositories");

const context = (): CommandContext => ({
    navigate: mocks.navigate,
    location: { pathname: "/", search: "" },
    tabs: { cycle: vi.fn(), select: vi.fn(), closeCurrent: vi.fn(), closeAll: vi.fn() },
});
const run = (id: string) => findCommand(id)!.run(context());

describe("note commands", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useRealTimers();
        mocks.state.note = null;
    });

    it("prefills the title and updates the first Markdown heading when renaming", async () => {
        mocks.state.note = {
            id: "note-1",
            title: "Current note",
            content: "\n# Current note\n\nBody",
            filePath: "/workspace/current-note.md",
        };

        run("note.rename");

        expect(mocks.ui.setPrompt).toHaveBeenCalledWith(
            expect.objectContaining({ open: true, title: "Rename note", initialValue: "Current note", placeholder: "Note title" }),
        );
        mocks.ui.setPrompt.mock.calls.at(-1)?.[0].onConfirm("Renamed note");
        await waitFor(() => {
            expect(mocks.dispatch.updateNoteContent).toHaveBeenCalledWith("note-1", "\n# Renamed note\n\nBody");
            expect(mocks.dispatch.updateNoteTitle).toHaveBeenCalledWith("note-1", "Renamed note");
        });
    });

    it("renames a note that has no heading without changing its content", async () => {
        mocks.state.note = { id: "note-1", title: "Current note", content: "Body", filePath: "/workspace/a.md" };

        run("note.rename");
        mocks.ui.setPrompt.mock.calls.at(-1)?.[0].onConfirm("Renamed note");

        await waitFor(() => expect(mocks.dispatch.updateNoteTitle).toHaveBeenCalledWith("note-1", "Renamed note"));
        expect(mocks.dispatch.updateNoteContent).not.toHaveBeenCalled();
    });

    it("does not change LaTeX source when renaming a note", async () => {
        mocks.state.note = {
            id: "note-1",
            title: "Paper",
            content: String.raw`\documentclass{article}`,
            filePath: "/workspace/paper.tex",
        };

        run("note.rename");
        mocks.ui.setPrompt.mock.calls.at(-1)?.[0].onConfirm("Updated paper title");

        await waitFor(() => expect(mocks.dispatch.updateNoteTitle).toHaveBeenCalledWith("note-1", "Updated paper title"));
        expect(mocks.dispatch.updateNoteContent).not.toHaveBeenCalled();
    });

    it("adds the current note to the favorites, and removes it when it is one", async () => {
        const favorite = findCommand("note.add-favorite")!;
        mocks.state.note = Note.parse({ id: "n", title: "N", content: "x", favorite: false });
        expect(commandTitle(favorite)).toBe("Add current note as favorite");
        await run("note.add-favorite");
        expect(repositories.notes.update).toHaveBeenLastCalledWith("n", expect.objectContaining({ favorite: true }));

        mocks.state.note = Note.parse({ id: "n", title: "N", content: "x", favorite: true });
        expect(favorite.when?.(context())).toBe(true);
        expect(commandTitle(favorite)).toBe("Remove current note from favorites");
        await run("note.add-favorite");
        expect(repositories.notes.update).toHaveBeenLastCalledWith("n", expect.objectContaining({ favorite: false }));
    });

    it("is only offered when there is a note to change", () => {
        const rename = findCommand("note.rename")!;

        expect(rename.when?.(context())).toBe(false);
        mocks.state.note = { id: "n", title: "N" };
        expect(rename.when?.(context())).toBe(true);
    });

    it("adds frontmatter to the current note", () => {
        mocks.state.note = { id: "note-1", title: "Note", favorite: false };

        run("note.add-frontmatter");

        expect(mocks.addFrontmatter).toHaveBeenCalledOnce();
    });

    it("opens the create note dialog for a drawing, after the picker closes", () => {
        vi.useFakeTimers();
        const command = findCommand("note.new-excalidraw")!;

        expect(command.afterPaletteCloses).toBe(true);
        run("note.new-excalidraw");

        expect(mocks.dispatch.setCreateNoteDialog).toHaveBeenCalledWith({ isOpen: true, type: "excalidraw" });
    });

    it("creates a new terminal tab", async () => {
        await run("terminal.new");

        expect(mocks.dispatch.addTerminalTab).toHaveBeenCalledWith("terminal-session-id");
        expect(mocks.navigate).toHaveBeenCalledWith("/terminal/terminal-session-id");
    });

    it("opens the help dialog without a shortcut of its own", () => {
        run("about.shortcuts");

        expect(findCommand("about.shortcuts")!.shortcuts).toBeUndefined();
        expect(mocks.dispatch.help).toHaveBeenCalledWith(true);
        expect(mocks.navigate).not.toHaveBeenCalled();
    });
});
