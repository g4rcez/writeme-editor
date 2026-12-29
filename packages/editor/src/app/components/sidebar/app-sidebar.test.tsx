import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    sections: { workspace: true, recent: true, files: true },
    notes: [] as Array<{ id: string; title: string; deletedAt: null; noteType: string; updatedAt: string }>,
    toggleSection: vi.fn(),
    toggleExplorer: vi.fn(),
    createNote: vi.fn(),
    navigate: vi.fn(),
}));

vi.mock("@/store/ui.store", () => ({
    useUIStore: () => [{ sections: mocks.sections }],
    uiDispatch: { toggleSidebarSection: mocks.toggleSection, toggleExplorer: mocks.toggleExplorer },
}));
vi.mock("@/store/global.store", () => ({
    useGlobalStore: () => [{ notes: mocks.notes, directory: "/home/me/notes", explorerRoot: "/home/me/notes" }],
    globalDispatch: { setCreateNoteDialog: mocks.createNote },
}));
vi.mock("@/app/keyboard/use-command-context", () => ({
    useCommandContext: () => ({ navigate: mocks.navigate, location: { pathname: "/", search: "" }, tabs: {} }),
}));
vi.mock("@/app/picker/open-note", () => ({ openNote: vi.fn() }));
vi.mock("@/lib/is-electron", () => ({ isElectron: () => true }));
vi.mock("@/app/components/explorer/explorer-pane", () => ({
    ExplorerPane: () => (
        <div>
            <input aria-label="Filter files" />
            <div role="tree">
                <div role="treeitem" tabIndex={0} aria-selected="true">first.md</div>
                <div role="treeitem" tabIndex={-1} aria-selected="false">last.md</div>
            </div>
        </div>
    ),
}));

const { AppSidebar } = await import("./app-sidebar");
const { pickerDispatch, usePickerStore } = await import("@/app/picker/picker-store");

const renderAt = (path: string) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <AppSidebar />
        </MemoryRouter>,
    );

const note = (id: string, title: string, updatedAt: string) => ({
    id,
    title,
    updatedAt,
    deletedAt: null,
    noteType: "note",
});

describe("AppSidebar", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.sections = { workspace: true, recent: true, files: true };
        mocks.notes = [];
        pickerDispatch.close();
    });
    afterEach(cleanup);

    it("has the pages, the workspace, the search and new note buttons, and the settings", () => {
        renderAt("/");
        for (const name of ["Home", "Today", "Open tasks", "All notes", "Views", "Groups", "Settings"]) {
            expect(screen.getByRole("button", { name })).toBeInTheDocument();
        }
        expect(screen.getByTitle("Switch workspace")).toHaveTextContent("notes");
        expect(screen.getByRole("button", { name: "Search notes" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "New note" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Hide the sidebar" })).toBeInTheDocument();
    });

    it("marks the page that is open", () => {
        renderAt("/tasks");
        expect(screen.getByRole("button", { name: "Open tasks" })).toHaveAttribute("aria-current", "page");
        expect(screen.getByRole("button", { name: "Home" })).not.toHaveAttribute("aria-current");
    });

    it("runs the command of a page, like the keyboard does", () => {
        renderAt("/");
        fireEvent.click(screen.getByRole("button", { name: "Today" }));
        expect(mocks.navigate).toHaveBeenCalledWith("/today");
    });

    it("opens search and the workspaces, and starts a note", () => {
        renderAt("/");
        fireEvent.click(screen.getByRole("button", { name: "New note" }));
        expect(mocks.createNote).toHaveBeenCalledWith({ isOpen: true, type: "note" });
        fireEvent.click(screen.getByRole("button", { name: "Search notes" }));
        expect(usePickerStore.getState()).toMatchObject({ open: true, source: "notes" });
        pickerDispatch.close();
        fireEvent.click(screen.getByTitle("Switch workspace"));
        expect(usePickerStore.getState()).toMatchObject({ open: true, source: "workspaces" });
    });

    it("lists the notes edited last, newest first, and drops the section when there are none", () => {
        renderAt("/");
        expect(screen.queryByRole("region", { name: "Recent" })).toBeNull();
        cleanup();

        mocks.notes = [note("a", "Older", "2026-01-01T00:00:00Z"), note("b", "Newer", "2026-02-01T00:00:00Z")];
        renderAt("/");
        const recent = screen.getByRole("region", { name: "Recent" });
        const titles = within(recent).getAllByRole("button").map((button) => button.textContent);
        expect(titles).toEqual(["Recent", "Newer", "Older"]);
    });

    it("folds a section from its title and with the arrow keys", () => {
        renderAt("/");
        const title = screen.getByRole("button", { name: "Workspace" });
        expect(title).toHaveAttribute("aria-expanded", "true");
        fireEvent.click(title);
        expect(mocks.toggleSection).toHaveBeenCalledWith("workspace");
        mocks.toggleSection.mockClear();

        title.focus();
        fireEvent.keyDown(title, { key: "ArrowLeft" });
        expect(mocks.toggleSection).toHaveBeenCalledWith("workspace");
    });

    it("walks down the pages with the arrow keys and on into the file tree, and back", () => {
        renderAt("/");
        const home = screen.getByRole("button", { name: "Home" });
        home.focus();
        fireEvent.keyDown(home, { key: "ArrowDown" });
        expect(screen.getByRole("button", { name: "Today" })).toHaveFocus();

        const files = screen.getByRole("button", { name: "Files" });
        files.focus();
        fireEvent.keyDown(files, { key: "ArrowDown" });
        expect(screen.getByRole("treeitem", { name: "first.md" })).toHaveFocus();

        const last = screen.getByRole("treeitem", { name: "last.md" });
        last.focus();
        fireEvent.keyDown(last, { key: "ArrowDown" });
        expect(screen.getByRole("button", { name: "Settings" })).toHaveFocus();

        fireEvent.keyDown(screen.getByRole("button", { name: "Settings" }), { key: "ArrowUp" });
        expect(screen.getByRole("treeitem", { name: "first.md" })).toHaveFocus();

        fireEvent.keyDown(screen.getByRole("treeitem", { name: "first.md" }), { key: "ArrowUp" });
        expect(files).toHaveFocus();
    });

    it("is a single tab stop among the pages", () => {
        renderAt("/today");
        const stops = ["Home", "Today", "Open tasks", "All notes", "Settings"].filter(
            (name) => screen.getByRole("button", { name }).getAttribute("tabindex") === "0",
        );
        expect(stops).toEqual(["Today"]);
    });
});
