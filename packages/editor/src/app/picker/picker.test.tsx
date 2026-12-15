import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Note } from "@/store/note";
import type { PickerEnv } from "./types";

const mocks = vi.hoisted(() => ({
    run: vi.fn(),
    openNotes: vi.fn(),
    favorite: vi.fn(),
    rename: vi.fn(),
    trash: vi.fn(),
    env: null as unknown,
    stream: vi.fn(),
    action: vi.fn(),
}));

vi.mock("@g4rcez/components", () => ({
    css: (...classes: Array<string | false | undefined>) => classes.filter(Boolean).join(" "),
    Modal: ({ open, children }: { open: boolean; children: ReactNode }) =>
        open ? <div role="dialog" aria-label="Find">{children}</div> : null,
    Input: ({ hiddenLabel: _hidden, ref, ...props }: Record<string, unknown>) => (
        <input ref={ref as never} {...(props as object)} />
    ),
}));
vi.mock("@tanstack/react-virtual", () => ({
    useVirtualizer: ({ count }: { count: number }) => ({
        getTotalSize: () => count * 52,
        scrollToIndex: vi.fn(),
        getVirtualItems: () =>
            Array.from({ length: count }, (_, index) => ({ index, key: index, start: index * 52, size: 52 })),
    }),
}));
vi.mock("./use-picker-env", () => ({
    usePickerEnv: (_open: boolean, _source: string, scope: unknown) => ({ ...(mocks.env as object), scope }),
}));
vi.mock("./open-note", () => ({
    openNotes: mocks.openNotes,
    openNote: vi.fn(),
    openNoteBeside: vi.fn(),
    openTodayNote: vi.fn(),
}));
vi.mock("./note-actions", () => ({
    toggleNoteFavorite: mocks.favorite,
    renameNoteWithPrompt: mocks.rename,
    trashNoteWithConfirm: mocks.trash,
}));
vi.mock("./picker-preview", () => ({ default: () => <div>preview</div> }));
vi.mock("@/app/elements/shortcut-items", () => ({ mapShortcutOS: (value: string) => value }));
vi.mock("./sources", async () => {
    const note = (title: string) => Note.parse({ id: title.toLowerCase(), title, content: "x" });
    const make = (id: string, titles: Array<string>) => ({
        id,
        label: id,
        placeholder: `${id} placeholder`,
        items: (query: string) =>
            titles
                .filter((title) => title.toLowerCase().includes(query.toLowerCase()))
                .map((title) => ({
                    id: title,
                    title,
                    note: id === "commands" ? undefined : note(title),
                    run: (options: unknown) => mocks.run(id, title, options),
                })),
    });
    const grouped = {
        id: "text",
        label: "text",
        placeholder: "text placeholder",
        items: () => [],
        stream: (
            query: string,
            _env: unknown,
            _options: unknown,
            _signal: AbortSignal,
            publish: (update: unknown) => void,
        ) => {
            mocks.stream(query);
            const lines = query
                ? [
                      { id: "h1", header: true, title: "Note one", run: () => undefined },
                      { id: "l1", title: "first line", note: note("One"), run: (options: unknown) => mocks.run("text", "first", options) },
                      { id: "l2", title: "second line", note: note("Two"), run: (options: unknown) => mocks.run("text", "second", options) },
                  ]
                : [];
            publish({ items: lines, status: query ? "done" : "idle", summary: { lines: lines.length - 1, notes: 1 } });
        },
    };
    const listed = {
        id: "tags",
        label: "tags",
        dialogName: "Tags",
        placeholder: "tags placeholder",
        empty: () => "No tags here.",
        items: (query: string, env: { scope: { id: string } | null }) => {
            if (env.scope) {
                return [{ id: "n1", title: `Note of ${env.scope.id}`, note: note("Tagged"), run: (options: unknown) => mocks.run("tags", "note", options) }];
            }
            const tags = [
                {
                    id: "tag:work",
                    title: "#work",
                    enter: { kind: "tag", id: "work", label: "#work" },
                    actions: [{ id: "page", label: "open the tag page", code: "KeyO", key: "Alt+O", run: () => mocks.action("page") }],
                    run: () => mocks.run("tags", "page", {}),
                },
                {
                    id: "tag:kept",
                    title: "#kept",
                    keepOpen: true,
                    actions: [],
                    run: () => mocks.run("tags", "kept", {}),
                },
            ];
            return tags.filter((item) => item.title.includes(query));
        },
    };
    return {
        PICKER_SOURCE_ORDER: ["notes", "text", "recent", "tabs", "commands", "tags"],
        PICKER_TAB_SOURCES: ["notes", "text", "recent", "tabs", "commands"],
        PICKER_SOURCES: {
            notes: make("notes", ["Alpha", "Beta", "Gamma"]),
            text: grouped,
            tags: listed,
            recent: make("recent", ["Recent one"]),
            tabs: make("tabs", ["Tab one"]),
            commands: make("commands", ["Do something"]),
        },
    };
});

const { Picker } = await import("./picker");
const { pickerDispatch, usePickerStore } = await import("./picker-store");

const input = () => screen.getByRole("combobox");
const key = (init: KeyboardEventInit) => fireEvent.keyDown(input(), init);
const selected = () => screen.getByRole("option", { selected: true }).textContent;

describe("Picker", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.env = { commandContext: { navigate: vi.fn() } } as unknown as PickerEnv;
        window.matchMedia = ((query: string) => ({
            matches: false,
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        })) as never;
        act(() => pickerDispatch.close());
        act(() => pickerDispatch.open("notes"));
    });
    afterEach(cleanup);

    it("shows nothing while it is closed", () => {
        act(() => pickerDispatch.close());
        render(<Picker />);

        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("lists the notes and filters as you type, naming the list in the field", () => {
        render(<Picker />);

        expect(screen.getAllByRole("option")).toHaveLength(3);
        expect(input()).toHaveAttribute("placeholder", "notes placeholder");
        fireEvent.change(input(), { target: { value: "ga" } });

        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Gamma"]);
        expect(usePickerStore.getState().query).toBe("ga");
    });

    it("says when nothing matches", () => {
        render(<Picker />);
        fireEvent.change(input(), { target: { value: "zzz" } });

        expect(screen.getByText("Nothing matches.")).toBeInTheDocument();
        key({ key: "Enter" });
        expect(mocks.run).not.toHaveBeenCalled();
    });

    it("moves with the arrows, Ctrl+J, Ctrl+K and the page keys, and stops at the ends", () => {
        render(<Picker />);
        expect(selected()).toBe("Alpha");

        key({ key: "ArrowDown" });
        expect(selected()).toBe("Beta");
        key({ key: "j", ctrlKey: true });
        expect(selected()).toBe("Gamma");
        key({ key: "ArrowDown" });
        expect(selected()).toBe("Gamma");
        key({ key: "k", ctrlKey: true });
        expect(selected()).toBe("Beta");
        key({ key: "ArrowUp" });
        key({ key: "ArrowUp" });
        expect(selected()).toBe("Alpha");
        key({ key: "PageDown" });
        expect(selected()).toBe("Gamma");
        key({ key: "PageUp" });
        expect(selected()).toBe("Alpha");
    });

    it("opens the selected item with Enter and closes", () => {
        render(<Picker />);
        key({ key: "ArrowDown" });
        key({ key: "Enter" });

        expect(mocks.run).toHaveBeenCalledWith("notes", "Beta", { split: false });
        expect(usePickerStore.getState().open).toBe(false);
    });

    it("opens beside with Ctrl+Enter or Cmd+Enter", () => {
        render(<Picker />);
        key({ key: "Enter", ctrlKey: true });
        expect(mocks.run).toHaveBeenLastCalledWith("notes", "Alpha", { split: true });

        act(() => pickerDispatch.open("notes"));
        key({ key: "Enter", metaKey: true });
        expect(mocks.run).toHaveBeenLastCalledWith("notes", "Alpha", { split: true });
    });

    it("does not act on Enter while an input method is composing", () => {
        render(<Picker />);
        fireEvent.keyDown(input(), { key: "Enter", isComposing: true });

        expect(mocks.run).not.toHaveBeenCalled();
    });

    it("marks several notes with Tab and opens them together", () => {
        render(<Picker />);
        key({ key: "Tab" });
        key({ key: "Tab" });
        expect(screen.getAllByText("●")).toHaveLength(2);
        key({ key: "Enter" });

        expect(mocks.openNotes).toHaveBeenCalledWith(["alpha", "beta"], expect.anything());
        expect(mocks.run).not.toHaveBeenCalled();
    });

    it("keeps the marks when the search changes, so notes from different searches open together", () => {
        render(<Picker />);
        key({ key: "Tab" });
        fireEvent.change(input(), { target: { value: "gam" } });
        key({ key: "Tab" });
        key({ key: "Enter" });

        expect(mocks.openNotes).toHaveBeenCalledWith(["alpha", "gamma"], expect.anything());
    });

    it("lets Tab unmark a note, and does nothing for an item that is not a note", () => {
        render(<Picker />);
        key({ key: "Tab" });
        key({ key: "ArrowUp" });
        key({ key: "Tab" });
        expect(screen.queryAllByText("●")).toHaveLength(0);

        act(() => pickerDispatch.setSource("commands"));
        key({ key: "Tab" });
        expect(screen.queryAllByText("●")).toHaveLength(0);
    });

    it("switches the list with Alt+Arrow keys and with the buttons, going around", () => {
        render(<Picker />);

        key({ key: "ArrowRight", altKey: true });
        expect(usePickerStore.getState().source).toBe("text");
        key({ key: "ArrowRight", altKey: true });
        expect(usePickerStore.getState().source).toBe("recent");
        key({ key: "ArrowLeft", altKey: true });
        key({ key: "ArrowLeft", altKey: true });
        key({ key: "ArrowLeft", altKey: true });
        expect(usePickerStore.getState().source).toBe("tags");
        fireEvent.click(screen.getByRole("button", { name: "tabs" }));
        expect(usePickerStore.getState().source).toBe("tabs");
        expect(screen.getByRole("button", { name: "tabs" })).toHaveAttribute("aria-pressed", "true");
    });

    it("starts at the first row again after a new search or list", () => {
        render(<Picker />);
        key({ key: "ArrowDown" });
        fireEvent.change(input(), { target: { value: "a" } });

        expect(selected()).toBe("Alpha");
    });

    it("favorites, renames and trashes the selected note with Alt keys", () => {
        render(<Picker />);
        key({ key: "ArrowDown" });

        fireEvent.keyDown(input(), { key: "ƒ", code: "KeyF", altKey: true });
        expect(mocks.favorite).toHaveBeenCalledWith(expect.objectContaining({ id: "beta" }));

        fireEvent.keyDown(input(), { key: "®", code: "KeyR", altKey: true });
        expect(mocks.rename).toHaveBeenCalledWith(expect.objectContaining({ id: "beta" }));
        expect(usePickerStore.getState().open).toBe(false);

        act(() => pickerDispatch.open("notes"));
        key({ key: "Backspace", altKey: true });
        expect(mocks.trash).toHaveBeenCalledWith(expect.objectContaining({ id: "alpha" }));
    });

    it("has no note actions for a command", () => {
        act(() => pickerDispatch.open("commands"));
        render(<Picker />);
        fireEvent.keyDown(input(), { key: "ƒ", code: "KeyF", altKey: true });

        expect(mocks.favorite).not.toHaveBeenCalled();
        expect(screen.queryByText("favorite")).toBeNull();
    });

    it("opens an item that is clicked", async () => {
        render(<Picker />);
        fireEvent.click(screen.getByRole("option", { name: /Gamma/u }));

        await waitFor(() => expect(mocks.run).toHaveBeenCalledWith("notes", "Gamma", { split: false }));
    });

    it("takes focus back when something outside the dialog grabs it, such as an editor that loads late", async () => {
        const outside = document.createElement("div");
        outside.tabIndex = 0;
        document.body.append(outside);
        render(<Picker />);
        input().focus();

        outside.focus();

        await waitFor(() => expect(input()).toHaveFocus());
        outside.remove();
    });

    it("lets focus move to a button inside the dialog", async () => {
        render(<Picker />);
        input().focus();

        screen.getByRole("button", { name: "tabs" }).focus();
        await new Promise((resolve) => requestAnimationFrame(resolve));

        expect(screen.getByRole("button", { name: "tabs" })).toHaveFocus();
    });

    describe("a source that finds its items over time", () => {
        beforeEach(() => {
            act(() => pickerDispatch.open("text"));
        });

        it("asks for a search at every change, and says what to do when there is no text", () => {
            render(<Picker />);
            expect(screen.getByText("Type to search the text of your notes.")).toBeInTheDocument();

            fireEvent.change(input(), { target: { value: "fi" } });
            fireEvent.change(input(), { target: { value: "fir" } });

            expect(mocks.stream).toHaveBeenCalledWith("fir");
            expect(screen.getByText("2 lines in 1 note")).toBeInTheDocument();
        });

        it("shows the title of a group, which cannot be selected, and starts on the first line", () => {
            render(<Picker />);
            fireEvent.change(input(), { target: { value: "line" } });

            expect(screen.getByText("Note one")).toBeInTheDocument();
            expect(screen.getAllByRole("option")).toHaveLength(2);
            expect(selected()).toBe("first line");
            key({ key: "ArrowUp" });
            expect(selected()).toBe("first line");
            key({ key: "ArrowDown" });
            expect(selected()).toBe("second line");
            key({ key: "ArrowDown" });
            expect(selected()).toBe("second line");
            key({ key: "Enter" });
            expect(mocks.run).toHaveBeenCalledWith("text", "second", { split: false });
        });

        it("counts only the lines in the announcement", () => {
            render(<Picker />);
            fireEvent.change(input(), { target: { value: "line" } });

            expect(screen.getByRole("status")).toHaveTextContent("2 results");
        });

        it("switches case, whole word and regular expression with the buttons and with Alt keys", () => {
            render(<Picker />);
            const state = () => usePickerStore.getState().textOptions;

            fireEvent.click(screen.getByRole("button", { name: "Match case" }));
            expect(state().caseSensitive).toBe(true);
            expect(screen.getByRole("button", { name: "Match case" })).toHaveAttribute("aria-pressed", "true");
            fireEvent.keyDown(input(), { key: "w", code: "KeyW", altKey: true });
            fireEvent.keyDown(input(), { key: "e", code: "KeyE", altKey: true });
            expect(state()).toEqual({ caseSensitive: true, wholeWord: true, regex: true });
            fireEvent.keyDown(input(), { key: "c", code: "KeyC", altKey: true });
            expect(state().caseSensitive).toBe(false);
        });
    });

    it("does not offer text search options on a list that is not a search", () => {
        render(<Picker />);

        expect(screen.queryByRole("button", { name: "Match case" })).toBeNull();
    });

    describe("a list with lists inside, and items with actions of their own", () => {
        beforeEach(() => {
            act(() => pickerDispatch.open("tags"));
        });

        it("opens the list of an item with Enter instead of running it, and shows where it is", () => {
            render(<Picker />);

            key({ key: "Enter" });

            expect(mocks.run).not.toHaveBeenCalled();
            expect(usePickerStore.getState().scope).toEqual({ kind: "tag", id: "work", label: "#work" });
            expect(usePickerStore.getState().open).toBe(true);
            expect(screen.getByText("Note of work")).toBeInTheDocument();
            expect(screen.getByRole("button", { name: "#work ✕" })).toBeInTheDocument();
        });

        it("goes back with Backspace on an empty search, but not while there is text", () => {
            act(() => pickerDispatch.enterScope({ kind: "tag", id: "work", label: "#work" }));
            render(<Picker />);

            fireEvent.change(input(), { target: { value: "no" } });
            key({ key: "Backspace" });
            expect(usePickerStore.getState().scope).not.toBeNull();

            fireEvent.change(input(), { target: { value: "" } });
            key({ key: "Backspace" });
            expect(usePickerStore.getState().scope).toBeNull();
        });

        it("goes back when the chip is clicked", () => {
            act(() => pickerDispatch.enterScope({ kind: "tag", id: "work", label: "#work" }));
            render(<Picker />);

            fireEvent.click(screen.getByRole("button", { name: "#work ✕" }));

            expect(usePickerStore.getState().scope).toBeNull();
        });

        it("runs the action on its key, lists the actions in the footer, and leaves the note actions out", () => {
            render(<Picker />);

            expect(screen.getByText("open the tag page")).toBeInTheDocument();
            fireEvent.keyDown(input(), { key: "o", code: "KeyO", altKey: true });
            expect(mocks.action).toHaveBeenCalledWith("page");
            expect(screen.queryByText("rename")).toBeNull();
        });

        it("keeps the picker open for an item that is worked through", () => {
            render(<Picker />);
            key({ key: "ArrowDown" });

            key({ key: "Enter" });

            expect(mocks.run).toHaveBeenCalledWith("tags", "kept", {});
            expect(usePickerStore.getState().open).toBe(true);
        });

        it("says what the list is for when it is empty", () => {
            render(<Picker />);

            fireEvent.change(input(), { target: { value: "zzz" } });

            expect(screen.getByText("No tags here.")).toBeInTheDocument();
        });

        it("shows a list that has no button of its own as one more tab", () => {
            render(<Picker />);

            expect(screen.getByRole("button", { name: "tags" })).toHaveAttribute("aria-pressed", "true");
        });

        it("goes to the first list of the others when the lists go around", () => {
            act(() => pickerDispatch.setSource("commands"));
            render(<Picker />);

            key({ key: "ArrowRight", altKey: true });

            expect(usePickerStore.getState().source).toBe("tags");
            key({ key: "ArrowRight", altKey: true });
            expect(usePickerStore.getState().source).toBe("notes");
        });
    });

    it("keeps the selected row announced to assistive technology", () => {
        render(<Picker />);
        key({ key: "ArrowDown" });

        const active = input().getAttribute("aria-activedescendant");
        expect(active).toBeTruthy();
        expect(document.getElementById(active!)).toHaveTextContent("Beta");
        expect(screen.getByRole("status")).toHaveTextContent("3 results");
    });
});
