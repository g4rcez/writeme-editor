import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Note } from "@/store/note";

const mocks = vi.hoisted(() => ({
    electron: false,
    note: null as Note | null,
    directory: null as string | null,
    explorerOpen: false,
    toggle: vi.fn(),
}));

vi.mock("@/store/global.store", () => ({
    useGlobalStore: () => [{ note: mocks.note, directory: mocks.directory }],
}));
vi.mock("@/store/ui.store", () => ({
    useUIStore: () => [{ explorerOpen: mocks.explorerOpen }],
    uiDispatch: { toggleExplorer: mocks.toggle },
}));
vi.mock("./note-footer", () => ({ useEditorCounts: () => ({ counts: { chars: 10, words: 42, lines: 3 }, activeEditor: null }) }));
vi.mock("./note-save-status", () => ({ NoteSaveStatus: ({ noteId }: { noteId: string }) => <output>saved {noteId}</output> }));
vi.mock("@/app/extensions/neovim/status", () => ({ NeovimStatus: () => null }));
vi.mock("@/lib/is-electron", () => ({ isElectron: () => mocks.electron }));

const { SettingsService } = await import("@/store/settings");
const { StatusLine } = await import("./status-line");
const { pickerDispatch, usePickerStore } = await import("@/app/picker/picker-store");
const { sequenceDispatch } = await import("@/app/keyboard/sequence-store");

const renderAt = (path: string) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <StatusLine />
        </MemoryRouter>,
    );

describe("StatusLine", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.electron = false;
        mocks.note = null;
        mocks.directory = null;
        mocks.explorerOpen = false;
        pickerDispatch.close();
        act(() => sequenceDispatch.reset());
    });
    afterEach(() => {
        cleanup();
        Reflect.deleteProperty(window, "electronAPI");
    });

    it("shows the workspace folder with ~ for the home folder, and Local notes where there is no folder", async () => {
        renderAt("/");
        expect(screen.getByLabelText("Workspace folder")).toHaveTextContent("Local notes");
        cleanup();

        mocks.electron = true;
        mocks.directory = "/Users/ana/Documents/notes";
        Object.defineProperty(window, "electronAPI", {
            configurable: true,
            value: { env: { getHome: vi.fn().mockResolvedValue("/Users/ana") } },
        });
        renderAt("/");

        expect(await screen.findByText("~/Documents/notes")).toBeInTheDocument();
    });

    it("shows the path of the open note relative to the workspace, its save status and its words", () => {
        mocks.note = Note.parse({ id: "n1", title: "Plan", content: "x", filePath: "/workspace/docs/plan.md" });
        mocks.directory = "/workspace";

        renderAt("/note/n1");

        expect(screen.getByText("docs/plan.md")).toBeInTheDocument();
        expect(screen.getByText("saved n1")).toBeInTheDocument();
        expect(screen.getByText("42 words")).toBeInTheDocument();
    });

    it("calls a note that is not a file a local note, and names a page by what it is", () => {
        mocks.note = Note.parse({ id: "n1", title: "Plan", content: "x" });
        const first = renderAt("/note/n1");
        expect(screen.getByText("Plan · Local note")).toBeInTheDocument();
        first.unmount();

        renderAt("/settings/editor");

        expect(screen.getByText("Settings")).toBeInTheDocument();
        expect(screen.queryByText(/words/u)).toBeNull();
        expect(screen.queryByText(/^saved/u)).toBeNull();
    });

    it("has buttons for notes, commands and the explorer, for people who do not use the keys", () => {
        renderAt("/");

        fireEvent.click(screen.getByRole("button", { name: "Notes" }));
        expect(usePickerStore.getState()).toMatchObject({ open: true, source: "notes" });
        fireEvent.click(screen.getByRole("button", { name: "Commands" }));
        expect(usePickerStore.getState()).toMatchObject({ open: true, source: "commands" });
        fireEvent.click(screen.getByRole("button", { name: "Explorer" }));
        expect(mocks.toggle).toHaveBeenCalledOnce();
    });

    it("shows the key the user chose for a list, and no key when it was removed", () => {
        const settings = SettingsService.load();
        const load = vi.spyOn(SettingsService, "load").mockReturnValue({
            ...settings,
            keyOverrides: { "notes.find": { shortcuts: ["Mod+J"] }, "palette.open": { shortcuts: [], sequence: null } },
        });

        renderAt("/");

        expect(screen.getByRole("button", { name: "Notes" })).toHaveAttribute("title", "Find notes (Ctrl + J)");
        expect(screen.getByRole("button", { name: "Commands" })).toHaveAttribute("title", "Commands");
        load.mockRestore();
    });

    it("says whether the explorer is open", () => {
        mocks.explorerOpen = true;

        renderAt("/");

        expect(screen.getByRole("button", { name: "Explorer" })).toHaveAttribute("aria-pressed", "true");
    });

    it("shows the keys typed so far in a sequence", () => {
        renderAt("/");
        expect(screen.queryByLabelText("Keys typed")).toBeNull();

        act(() => {
            sequenceDispatch.start();
            sequenceDispatch.setKeys(["f", "g"]);
        });

        expect(screen.getByLabelText("Keys typed")).toHaveTextContent("f g");
    });

    it("keeps the class the tests and the editor look for", () => {
        renderAt("/");

        expect(screen.getByRole("contentinfo", { name: "Status" })).toHaveClass("writeme-editor-status-bar");
    });
});
