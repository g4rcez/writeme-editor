import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoteDetailsDialog } from "@/app/components/note-details-dialog";
import { globalDispatch } from "@/store/global.store";
import { Note, toNoteStub } from "@/store/note";

const mocks = vi.hoisted(() => ({ getOne: vi.fn(), getAll: vi.fn(), writeText: vi.fn() }));

vi.mock("@/store/repositories", () => ({
    repositories: { notes: { getOne: mocks.getOne, getAll: mocks.getAll, list: mocks.getAll } },
}));
vi.mock("@/app/notification-ref", () => ({ notificationRef: { current: null } }));

const words = (count: number) => Array.from({ length: count }, (_, i) => `w${"abcdefghij"[i % 10]}`);
// "Alpha" plus 36 words: 37 words in the body.
const BODY = `---\ntitle: Probe\ntags: [one, two]\n---\n\n# Alpha\n\n- ${words(12).join(" ")}\n- ${words(12).join(" ")}\n\n## ${words(12).join(" ")}\n`;
const WORDS_37 = /words?(\s*count)?\D{0,12}37(?!\d)|(?<!\d)37\s*words?/i;
const WORDS_0 = /words?(\s*count)?\D{0,4}0(?!\d)|(?<![\d-])0\s*words?|no words/i;

function makeNote(content: string): Note {
    const note = Note.new("Probe title", content);
    Object.assign(note, { createdAt: new Date(2026, 2, 30, 12), updatedAt: new Date(2026, 3, 9, 12) });
    return note;
}
const page = () => document.body.textContent ?? "";
const open = (note: Note, onClose = vi.fn()) => render(<NoteDetailsDialog note={note} open onClose={onClose} />);
const settle = () => new Promise((resolve) => setTimeout(resolve, 120));

beforeEach(() => {
    vi.clearAllMocks();
    mocks.writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: mocks.writeText } });
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: vi.fn((query: string) => ({ matches: false, media: query, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() })),
    });
});
afterEach(() => cleanup());

describe("probe", () => {
    it("b: shows the title", () => {
        open(makeNote(BODY));
        expect(page()).toContain("Probe title");
    });
    it("b: counts body words without frontmatter or markdown syntax", async () => {
        open(makeNote(BODY));
        await waitFor(() => expect(page()).toMatch(WORDS_37));
    });
    it("b: shows the created date", () => {
        open(makeNote(BODY));
        expect(page()).toContain("2026-03-30");
    });
    it("b: shows the updated date", () => {
        open(makeNote(BODY));
        expect(page()).toContain("2026-04-09");
    });
    it("b: copies the note link", async () => {
        const note = makeNote(BODY);
        open(note);
        fireEvent.click(screen.getByRole("button", { name: /copy.*link|link.*copy/i }));
        await waitFor(() => expect(mocks.writeText).toHaveBeenCalledWith(expect.stringContaining(`/note/${note.id}`)));
    });
    it("b: can be closed", async () => {
        const onClose = vi.fn();
        open(makeNote(BODY), onClose);
        fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape", code: "Escape" });
        await settle();
        if (!onClose.mock.calls.length) {
            for (const button of screen.queryAllByRole("button", { name: /close|done|cancel|dismiss/i })) fireEvent.click(button);
        }
        await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
    it("b: reachable from the command palette", () => {
        const root = path.resolve(__dirname, "..");
        const sources = readdirSync(root, { recursive: true, encoding: "utf8" })
            .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|probe|note-details-dialog/.test(file))
            .map((file) => readFileSync(path.join(root, file), "utf8"));
        expect(sources.some((text) => text.includes("<NoteDetailsDialog"))).toBe(true);
        expect(sources.some((text) => /["'`>]Note details/i.test(text))).toBe(true);
    });
    it("s: a note from a folder workspace list is loaded before counting", async () => {
        const full = makeNote(BODY);
        const stub = toNoteStub({ ...full });
        mocks.getOne.mockResolvedValue(full);
        mocks.getAll.mockResolvedValue([full]);
        globalDispatch.notes([stub]);
        open(stub);
        await waitFor(() => expect(page()).toMatch(WORDS_37));
    });
    it("s: a note that cannot be loaded is not reported as empty", async () => {
        const stub = toNoteStub({ ...makeNote(BODY) });
        mocks.getOne.mockRejectedValue(new Error("unreadable"));
        mocks.getAll.mockRejectedValue(new Error("unreadable"));
        globalDispatch.notes([stub]);
        vi.spyOn(console, "error").mockImplementation(() => {});
        open(stub);
        await settle();
        expect(page()).toContain("Probe title");
        expect(page()).not.toMatch(WORDS_0);
    });
    it("s: renders nothing when closed", () => {
        render(<NoteDetailsDialog note={makeNote(BODY)} open={false} onClose={vi.fn()} />);
        expect(page()).not.toContain("Probe title");
    });
    it("s: accepts dates that arrive as strings", () => {
        const note = makeNote(BODY);
        Object.assign(note, { createdAt: new Date(2026, 2, 30, 12).toISOString(), updatedAt: new Date(2026, 3, 9, 12).toISOString() });
        open(note);
        expect(page()).toContain("2026-03-30");
    });
    it("s: an empty note has zero words", async () => {
        open(makeNote(""));
        await waitFor(() => expect(page()).toMatch(WORDS_0));
    });
    it("s: a frontmatter-only note has zero words", async () => {
        open(makeNote("---\ntitle: only\n---\n"));
        await waitFor(() => expect(page()).toMatch(WORDS_0));
    });
});
