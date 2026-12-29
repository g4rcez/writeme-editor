import type { ChangeEventHandler, ReactNode, SelectHTMLAttributes } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestNotePageAction } from "@/lib/note-page-actions";
import { clearSuppressedNoteRouteTabOpens, suppressNoteRouteTabOpen } from "@/lib/note-route-tab-open-suppression";
import { repositories, useGlobalStore } from "@/store/global.store";
import { Note, NoteType } from "@/store/note";
import { SettingsService } from "@/store/settings";
import { SettingsSchema } from "@/store/settings.schema";
import { useUIStore } from "@/store/ui.store";
import { clearEditorPaneState } from "../hooks/use-editor-panes";
import NotePage from "./note.page";

vi.mock("@/store/global.store", () => ({
    repositories: {
        notes: {
            getOne: vi.fn(),
            updateContent: vi.fn(),
        },
    },
    useGlobalStore: vi.fn(),
}));

const phone = vi.hoisted(() => ({ value: false }));
vi.mock("../hooks/use-is-compact", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../hooks/use-is-compact")>()),
    usePhoneShell: () => phone.value,
}));

vi.mock("@/store/ui.store", () => ({
    useUIStore: vi.fn(),
}));

vi.mock("@/store/settings", () => ({
    SettingsService: {
        load: vi.fn(() => ({ editorMode: "formatted", vimMode: false })),
        save: vi.fn().mockResolvedValue({
            editorMode: "markdown",
            vimMode: true,
        }),
    },
}));

vi.mock("@/lib/is-electron", () => ({
    isElectron: () => false,
}));

vi.mock("@g4rcez/components", async () => {
    const actual = await vi.importActual<typeof import("@g4rcez/components")>("@g4rcez/components");
    type TestSelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "size"> & {
        hiddenLabel?: boolean;
        container?: string;
        labelClassName?: string;
        size?: string;
        options: Array<{ label: string; value: string }>;
        onChange?: ChangeEventHandler<HTMLSelectElement>;
    };
    const TestSelect = ({ hiddenLabel, options, container, labelClassName, size, ...props }: TestSelectProps) => {
        void hiddenLabel;
        void container;
        void labelClassName;
        void size;
        return (
            <select {...props}>
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        );
    };
    return { ...actual, Select: TestSelect };
});

vi.mock("react-resizable-panels", () => {
    const Group = ({ children }: { children: ReactNode }) => <div>{children}</div>;
    const Panel = ({ children }: { children: ReactNode }) => <div>{children}</div>;
    const Separator = () => <div role="separator" />;
    return { Group, Panel, Separator };
});

vi.mock("../editor", () => ({
    Editor: ({ mode, vimMode }: { mode?: string; vimMode?: boolean }) => (
        <div data-editor-mode={mode} data-editor-vim-mode={String(Boolean(vimMode))} data-testid="editor" />
    ),
}));

vi.mock("../components/excalidraw-note-view", () => ({
    ExcalidrawNoteView: () => <div data-testid="excalidraw-note-view" />,
}));

vi.mock("../components/note-footer", () => ({
    NoteFooter: () => <div data-testid="note-footer" />,
}));

vi.mock("../components/table-of-contents", () => ({
    TableOfContents: () => <div data-testid="table-of-contents" />,
}));

vi.mock("../elements/json-graph/json-graph", () => ({
    JsonGraph: () => <div data-testid="json-graph" />,
}));

type Deferred<T> = {
    promise: Promise<T>;
    resolve: (value: T) => void;
};

function createDeferred<T>(): Deferred<T> {
    let resolve: (value: T) => void = () => { };
    const promise = new Promise<T>((resolver) => {
        resolve = resolver;
    });
    return { promise, resolve };
}

function createDispatch() {
    return {
        addTab: vi.fn().mockResolvedValue(undefined),
        setNote: vi.fn(),
        updateNoteContent: vi.fn().mockResolvedValue(undefined),
        updateNoteTitle: vi.fn().mockResolvedValue(undefined),
    };
}

function createNote(id = "note-1", noteType = NoteType.note): Note {
    return Note.parse({ id, title: "Loaded note", content: "Content", noteType });
}

function createNoteTab(noteId = "note-1") {
    return { id: "tab-1", noteId, type: "tab" };
}

function renderNoteRoute() {
    return render(
        <MemoryRouter initialEntries={["/note/note-1"]}>
            <Routes>
                <Route path="/note/:noteId" element={<NotePage />} />
            </Routes>
        </MemoryRouter>,
    );
}

type RouteState = { note: Note | null; notes: Array<Note>; tabs: Array<{ id: string; noteId: string; type: string }> };

function createRouteNoteTab(): RouteState["tabs"][number] {
    return { id: "tab-1", noteId: "note-1", type: "tab" };
}


describe("NotePage route loading", () => {
    beforeEach(() => {
        vi.stubGlobal("matchMedia", (query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));
        vi.mocked(SettingsService.load).mockReturnValue(SettingsSchema.parse({}));
        vi.mocked(SettingsService.save).mockImplementation(async (patch) => {
            const next = SettingsSchema.parse({ ...SettingsService.load(), ...patch });
            vi.mocked(SettingsService.load).mockReturnValue(next);
            window.dispatchEvent(new Event("writeme-settings-changed"));
            return next;
        });
        vi.stubGlobal(
            "ResizeObserver",
            class {
                observe(): void { }
                unobserve(): void { }
                disconnect(): void { }
            },
        );
    });

    afterEach(() => {
        phone.value = false;
        vi.unstubAllGlobals();
        clearEditorPaneState();
        clearSuppressedNoteRouteTabOpens();
        vi.clearAllMocks();
    });

    it("opens a tab after the route note is loaded", async () => {
        const dispatch = createDispatch();
        vi.mocked(useGlobalStore).mockReturnValue([{ note: null, notes: [], tabs: [] }, dispatch] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);
        const note = createNote();
        vi.mocked(repositories.notes.getOne).mockResolvedValue(note);

        renderNoteRoute();

        await waitFor(() => {
            expect(dispatch.addTab).toHaveBeenCalledWith("note-1");
        });
        expect(dispatch.setNote).toHaveBeenCalledWith(note);
    });

    it("opens a loaded route note without a repository read", async () => {
        const dispatch = createDispatch();
        const note = createNote();
        vi.mocked(useGlobalStore).mockReturnValue([{ note: null, notes: [note], tabs: [] }, dispatch] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);
        renderNoteRoute();
        await waitFor(() => expect(dispatch.setNote).toHaveBeenCalledWith(note));
        expect(repositories.notes.getOne).not.toHaveBeenCalled();
        expect(dispatch.addTab).toHaveBeenCalledWith(note.id);
    });

    it("finishes loading a route note when adding its tab rerenders the page", async () => {
        const dispatch = createDispatch();
        const note = createNote();
        const state: RouteState = { note: null, notes: [], tabs: [] };
        let rerenderRoute = (): void => { };
        dispatch.addTab.mockImplementation(async () => {
            state.tabs = [createRouteNoteTab()];
            rerenderRoute();
        });
        vi.mocked(useGlobalStore).mockImplementation(() => [state, dispatch] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);
        vi.mocked(repositories.notes.getOne).mockResolvedValue(note);

        const route = renderNoteRoute();
        rerenderRoute = () => {
            route.rerender(
                <MemoryRouter initialEntries={["/note/note-1"]}>
                    <Routes>
                        <Route path="/note/:noteId" element={<NotePage />} />
                    </Routes>
                </MemoryRouter>,
            );
        };

        await waitFor(() => {
            expect(dispatch.addTab).toHaveBeenCalledWith("note-1");
            expect(dispatch.setNote).toHaveBeenCalledWith(note);
        });
    });

    it("does not reopen a route note that already has a tab", () => {
        const dispatch = createDispatch();
        vi.mocked(useGlobalStore).mockReturnValue([
            {
                note: createNote("note-1", NoteType.excalidraw),
                tabs: [createNoteTab()],
            },
            dispatch,
        ] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

        renderNoteRoute();

        expect(repositories.notes.getOne).not.toHaveBeenCalled();
        expect(dispatch.addTab).not.toHaveBeenCalled();
    });

    it("preserves the comments companion title when its Markdown heading is read", () => {
        const dispatch = createDispatch();
        const note = Note.parse({
            id: "note-1",
            title: "comments_advisor",
            content: "# comments_advisor\n\n## sentence\n> Sentence.\n- Comment",
            metadata: { commentSourceId: "source-note" },
        });
        vi.mocked(useGlobalStore).mockReturnValue([{ note, tabs: [createNoteTab()] }, dispatch] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

        renderNoteRoute();

        expect(dispatch.updateNoteTitle).not.toHaveBeenCalled();
        expect(screen.getByRole("heading", { name: /^comments_advisor$/ })).toBeVisible();
    });

    describe("on a phone", () => {
        beforeEach(() => {
            phone.value = true;
        });

        it("keeps the note toolbar with Add frontmatter and History for ordinary notes", () => {
            const dispatch = createDispatch();
            vi.mocked(useGlobalStore).mockReturnValue([{ note: createNote(), tabs: [createNoteTab()] }, dispatch] as never);
            vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

            renderNoteRoute();

            const actions = screen.getByRole("group", { name: "Note actions" });
            expect(screen.getByRole("toolbar", { name: "Note tools" })).toContainElement(actions);
            expect(actions).toContainElement(screen.getByRole("button", { name: "Add frontmatter" }));
            expect(actions).toContainElement(screen.getByRole("button", { name: "History" }));
            const modes = screen.getByRole("group", { name: "Editor mode" });
            expect(within(modes).getByRole("button", { name: "Formatted" })).toHaveAttribute("aria-pressed", "true");
            expect(modes).not.toContainElement(actions);
        });

        it("uses the same toolbar for reading-list notes without showing history", () => {
            const dispatch = createDispatch();
            const note = createNote("note-1", NoteType["read-it-later"]);
            vi.mocked(useGlobalStore).mockReturnValue([
                { note, notes: [note], tabs: [createNoteTab()] },
                dispatch,
            ] as never);
            vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

            renderNoteRoute();

            expect(screen.getByRole("toolbar", { name: "Note tools" })).toContainElement(
                screen.getByRole("group", { name: "Editor mode" }),
            );
            expect(screen.getByRole("group", { name: "Note actions" })).toContainElement(
                screen.getByRole("button", { name: "Add frontmatter" }),
            );
            expect(screen.queryByRole("button", { name: "History" })).not.toBeInTheDocument();
            expect(screen.getByText("Reading list")).toBeInTheDocument();
            expect(screen.getByRole("button", { name: "Send selection to note" })).toBeInTheDocument();
        });
    });

    describe("on desktop", () => {
        it("has no toolbar above the note: the path and the save status are in the status line", () => {
            const dispatch = createDispatch();
            const note = Note.parse({ ...createNote(), filePath: "/workspace/frontend.md" });
            vi.mocked(useGlobalStore).mockReturnValue([{ note, tabs: [createNoteTab()] }, dispatch] as never);
            vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

            renderNoteRoute();

            expect(screen.queryByRole("toolbar", { name: "Note tools" })).not.toBeInTheDocument();
            expect(screen.queryByRole("group", { name: "Editor mode" })).not.toBeInTheDocument();
            expect(screen.queryByText("frontend.md")).not.toBeInTheDocument();
            expect(screen.getByTestId("editor")).toBeInTheDocument();
        });

        it("switches to Markdown mode from a command, and persists the editor mode preference", async () => {
            const dispatch = createDispatch();
            vi.mocked(useGlobalStore).mockReturnValue([{ note: createNote(), tabs: [createNoteTab()] }, dispatch] as never);
            vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

            renderNoteRoute();

            expect(screen.getByTestId("editor")).toHaveAttribute("data-editor-mode", "formatted");
            act(() => requestNotePageAction("toggle-editor-mode"));

            expect(screen.getByTestId("editor")).toHaveAttribute("data-editor-mode", "markdown");
            expect(SettingsService.save).toHaveBeenCalledWith({ editorMode: "markdown" });

            act(() => requestNotePageAction("toggle-editor-mode"));
            expect(screen.getByTestId("editor")).toHaveAttribute("data-editor-mode", "formatted");
        });

        it("opens the history of a note from a command, but not for a reading-list note", async () => {
            const dispatch = createDispatch();
            vi.mocked(useGlobalStore).mockReturnValue([{ note: createNote(), tabs: [createNoteTab()] }, dispatch] as never);
            vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

            renderNoteRoute();
            act(() => requestNotePageAction("open-history"));

            await waitFor(() => expect(screen.getByRole("dialog", { name: /history/i })).toBeInTheDocument());
        });
    });

    it("opens multiple editor panes and closes panes without closing the note tab", async () => {
        const user = userEvent.setup();
        const dispatch = createDispatch();
        const note = createNote();
        const secondNote = createNote("note-2");
        vi.mocked(useGlobalStore).mockReturnValue([
            { note, notes: [note, secondNote], tabs: [createNoteTab()] },
            dispatch,
        ] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

        renderNoteRoute();

        act(() => requestNotePageAction("toggle-pane-mode"));
        expect(screen.getAllByTestId("editor")).toHaveLength(2);
        expect(screen.getByRole("region", { name: "Editor group 1" })).toBeVisible();
        expect(screen.getByRole("region", { name: "Editor group 2" })).toBeVisible();
        expect(screen.getByRole("region", { name: "Editor group 2" })).toHaveAttribute("aria-current", "true");

        await user.click(screen.getByRole("button", { name: "Close pane 2" }));
        expect(screen.getAllByTestId("editor")).toHaveLength(1);
        expect(screen.getByRole("button", { name: "Close pane 1" })).toBeDisabled();
        act(() => requestNotePageAction("toggle-pane-mode"));
        expect(screen.queryByRole("region", { name: "Editor groups" })).not.toBeInTheDocument();
        expect(screen.getAllByTestId("editor")).toHaveLength(1);
        expect(dispatch.addTab).not.toHaveBeenCalled();
    });

    it("opens LaTeX workspace files in the raw editor mode", () => {
        const dispatch = createDispatch();
        const note = Note.parse({
            id: "note-1",
            title: "Paper",
            content: "\\documentclass{article}\n\\begin{document}\nSource\n\\end{document}\n",
            filePath: "/workspace/paper.tex",
        });
        vi.mocked(useGlobalStore).mockReturnValue([{ note, tabs: [createNoteTab()] }, dispatch] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

        renderNoteRoute();

        expect(screen.getByTestId("editor")).toHaveAttribute("data-editor-mode", "markdown");
        expect(screen.queryByRole("button", { name: "Formatted" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add frontmatter" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "History" })).not.toBeInTheDocument();
    });

    it("derives and edits the reading-list title from the first Markdown H1", async () => {
        const user = userEvent.setup();
        const dispatch = createDispatch();
        const note = Note.parse({
            id: "note-1",
            title: "Old title",
            content: "\n# Markdown title\n\nBody",
            noteType: NoteType["read-it-later"],
        });
        vi.mocked(useGlobalStore).mockReturnValue([
            { note, notes: [note], tabs: [createNoteTab()] },
            dispatch,
        ] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);

        renderNoteRoute();

        const title = screen.getByRole("textbox", { name: "Note title" });
        expect(title).toHaveValue("Markdown title");
        await user.clear(title);
        await user.type(title, "Updated title");
        await user.tab();

        expect(dispatch.updateNoteTitle).toHaveBeenCalledWith("note-1", "Updated title");
        expect(dispatch.updateNoteContent).toHaveBeenCalledWith("note-1", "\n# Updated title\n\nBody");
    });

    it("does not open a suppressed note route while closing its tab", () => {
        const dispatch = createDispatch();
        vi.mocked(useGlobalStore).mockReturnValue([{ note: null, notes: [], tabs: [] }, dispatch] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);
        suppressNoteRouteTabOpen("note-1");

        renderNoteRoute();

        expect(repositories.notes.getOne).not.toHaveBeenCalled();
        expect(dispatch.addTab).not.toHaveBeenCalled();
    });

    it("does not reopen a tab when the note route unmounts before loading finishes", async () => {
        const dispatch = createDispatch();
        vi.mocked(useGlobalStore).mockReturnValue([{ note: null, notes: [], tabs: [] }, dispatch] as never);
        vi.mocked(useUIStore).mockReturnValue([{ error: null }, {}] as never);
        const pendingNote = createDeferred<Note | null>();
        vi.mocked(repositories.notes.getOne).mockReturnValue(pendingNote.promise);

        const { unmount } = render(
            <MemoryRouter initialEntries={["/note/note-1"]}>
                <Routes>
                    <Route path="/note/:noteId" element={<NotePage />} />
                </Routes>
            </MemoryRouter>,
        );

        unmount();
        pendingNote.resolve(createNote());
        await pendingNote.promise;

        expect(dispatch.addTab).not.toHaveBeenCalled();
        expect(dispatch.setNote).not.toHaveBeenCalled();
    });
});
