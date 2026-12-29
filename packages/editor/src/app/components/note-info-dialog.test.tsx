import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Note } from "@/store/note";

const mocks = vi.hoisted(() => ({ note: null as Note | null, setOpen: vi.fn() }));

vi.mock("@g4rcez/components", () => ({
    Modal: ({ open, title, children }: { open: boolean; title: string; children: ReactNode }) =>
        open ? <div role="dialog" aria-label={title}>{children}</div> : null,
}));
vi.mock("@/store/global.store", () => ({
    useGlobalStore: () => [{ note: mocks.note, open: true }, { setNoteInfoDialog: mocks.setOpen }],
}));

const { NoteInfoDialog } = await import("./note-info-dialog");

afterEach(cleanup);

describe("NoteInfoDialog", () => {
    it("shows the properties and the tags of the open note, from its tags and its text", () => {
        mocks.note = Note.parse({
            id: "n",
            title: "Harbour log",
            content: "Notes about #tides and #boats",
            tags: ["work"],
            filePath: "/workspace/harbour.md",
        });

        render(<NoteInfoDialog />);

        const properties = within(screen.getByRole("region", { name: "Properties" }));
        expect(properties.getByText("Harbour log")).toBeInTheDocument();
        expect(properties.getByText("Markdown")).toBeInTheDocument();
        expect(properties.getByText("/workspace/harbour.md")).toBeInTheDocument();
        const tags = within(screen.getByRole("region", { name: "Tags" }));
        expect(tags.getAllByRole("listitem").map((item) => item.textContent)).toEqual(expect.arrayContaining(["#work", "#tides", "#boats"]));
    });

    it("says it is a local note, and invites to add tags", () => {
        mocks.note = Note.parse({ id: "n", title: "", content: "plain", tags: [] });

        render(<NoteInfoDialog />);

        expect(screen.getByText("Local note")).toBeInTheDocument();
        expect(screen.getByText("Untitled")).toBeInTheDocument();
        expect(screen.getByText("Add tags to make this note easier to find.")).toBeInTheDocument();
    });

    it("shows nothing without a note", () => {
        mocks.note = null;

        const { container } = render(<NoteInfoDialog />);

        expect(container).toBeEmptyDOMElement();
    });
});
