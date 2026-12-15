import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Note } from "@/store/note";
import type { EditorMode } from "../editor";
import type { EditorPaneState } from "../hooks/use-editor-panes";
import { EditorPanes } from "./editor-panes";

vi.mock("../editor", () => ({
    Editor: ({ note, active, mode }: { note: Note; active: boolean; mode: EditorMode }) => (
        <div role="textbox" aria-label={`Editor for ${note.title}`} tabIndex={0} data-active={active} data-mode={mode}>
            {note.content}
        </div>
    ),
}));

beforeEach(() => {
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe(): void {}
            unobserve(): void {}
            disconnect(): void {}
        },
    );
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

function createProps() {
    const first = Note.new("First note", "First document");
    const second = Note.new("Second note", "Second document");
    const state: EditorPaneState = {
        rootNoteId: first.id,
        activePaneId: "pane-a",
        panes: [
            { id: "pane-a", noteId: first.id },
            { id: "pane-b", noteId: second.id },
        ],
    };
    return {
        state,
        currentNote: first,
        notes: [first, second],
        editorMode: "formatted" as const,
        vimMode: false,
        onActivate: vi.fn(),
        onSelectNote: vi.fn(),
        onRemove: vi.fn(),
    };
}

describe("editor groups", () => {
    it("shows independent documents and the active group", () => {
        const props = createProps();
        render(<EditorPanes {...props} />);

        expect(screen.getByRole("region", { name: "Editor groups" })).toBeVisible();
        expect(screen.getByRole("region", { name: "Editor group 1" })).toHaveAttribute("data-active", "true");
        expect(screen.getByRole("region", { name: "Editor group 2" })).toHaveAttribute("data-active", "false");
        expect(screen.getByRole("textbox", { name: "Editor for First note" })).toHaveTextContent("First document");
        expect(screen.getByRole("textbox", { name: "Editor for Second note" })).toHaveTextContent("Second document");
    });

    it("activates a group on pointer and keyboard focus", () => {
        const props = createProps();
        render(<EditorPanes {...props} />);

        fireEvent.pointerDown(screen.getByRole("region", { name: "Editor group 2" }));
        expect(props.onActivate).toHaveBeenLastCalledWith("pane-b");
        fireEvent.focus(screen.getByRole("textbox", { name: "Editor for First note" }));
        expect(props.onActivate).toHaveBeenLastCalledWith("pane-a");
    });

    it("marks the active group for assistive technology and for the eye", () => {
        const props = createProps();
        render(<EditorPanes {...props} />);

        expect(screen.getByRole("region", { name: "Editor group 1" })).toHaveAttribute("aria-current", "true");
        expect(screen.getByRole("region", { name: "Editor group 2" })).not.toHaveAttribute("aria-current");
        expect(screen.getByRole("region", { name: "Editor group 1" })).toHaveAttribute("data-editor-pane-id", "pane-a");
    });

    it("has no header for a split with one note, only a close button that shows on hover", () => {
        const props = createProps();
        render(<EditorPanes {...props} />);

        const group = within(screen.getByRole("region", { name: "Editor group 1" }));
        expect(group.queryByRole("tablist")).not.toBeInTheDocument();
        expect(group.getByRole("button", { name: "Close pane 1" })).toBeEnabled();
        expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Editor group \d actions/ })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add editor pane" })).not.toBeInTheDocument();
    });

    it("shows a tab strip for a split that holds more than one note", () => {
        const props = createProps();
        const [first, second] = props.notes;
        render(
            <EditorPanes
                {...props}
                state={{
                    ...props.state,
                    panes: [
                        { id: "pane-a", noteId: first!.id, noteIds: [first!.id, second!.id] },
                        { id: "pane-b", noteId: second!.id },
                    ],
                }}
            />,
        );

        const group = within(screen.getByRole("region", { name: "Editor group 1" }));
        expect(group.getByRole("tab", { name: "First note" })).toHaveAttribute("aria-selected", "true");
        expect(group.getByRole("tab", { name: "Second note" })).toBeInTheDocument();
        expect(group.getByRole("button", { name: "Close pane 1" })).toBeEnabled();
    });

    it("closes a group, but never the last one", () => {
        const props = createProps();
        const { rerender } = render(<EditorPanes {...props} />);

        fireEvent.click(screen.getByRole("button", { name: "Close pane 2" }));
        expect(props.onRemove).toHaveBeenCalledExactlyOnceWith("pane-b");

        rerender(
            <EditorPanes
                {...props}
                state={{ ...props.state, panes: [{ id: "pane-a", noteId: props.currentNote.id }] }}
            />,
        );
        expect(screen.getByRole("button", { name: "Close pane 1" })).toBeDisabled();
    });
});
