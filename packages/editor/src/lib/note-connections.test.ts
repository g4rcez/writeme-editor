import { beforeEach, describe, expect, it, vi } from "vitest";
import { Note } from "@/store/note";

const mocks = vi.hoisted(() => ({
    apply: vi.fn(async () => null),
    createTarget: vi.fn(),
    electron: false,
}));

vi.mock("@/lib/note-connection-actions", () => ({ applyConnectionRepair: mocks.apply, createConnectionTarget: mocks.createTarget }));
vi.mock("@/lib/is-electron", () => ({ isElectron: () => mocks.electron }));

const { collectNoteConnections, createMissingNote, linkMention, replacementForReference, repairReference } = await import("./note-connections");
const { extractNoteLinkReferences } = await import("./note-links");

const note = (id: string, title: string, content: string, extra: Partial<Note> = {}): Note => Note.parse({ id, title, content, ...extra });
const collect = (current: Note, notes: Array<Note>, extra: Record<string, unknown> = {}) =>
    collectNoteConnections({ note: current, notes, directory: null, fileStatuses: {}, contentsReady: true, ...extra });

describe("collectNoteConnections", () => {
    const target = note("t", "Target note", "Target body");

    it("finds the notes that a note links to, and counts the references to each", () => {
        const current = note("c", "Current", "See [[Target note]] and again [[Target note]].");

        const { items } = collect(current, [current, target]);

        expect(items).toEqual([{ kind: "outgoing", note: target, references: 2 }]);
    });

    it("finds the notes that link to it, once the text of notes has been read", () => {
        const current = note("c", "Current", "Body");
        const other = note("o", "Other", "Links to [[Current]] here");

        expect(collect(current, [current, other]).items).toEqual([expect.objectContaining({ kind: "incoming", note: other })]);
        const waiting = collect(current, [current, other], { contentsReady: false });
        expect(waiting.items).toEqual([]);
        expect(waiting.waitingForContents).toBe(true);
    });

    it("lists a reference to a note that does not exist as unresolved", () => {
        const current = note("c", "Current", "See [[Missing note]].");

        const { items } = collect(current, [current]);

        expect(items).toEqual([expect.objectContaining({ kind: "unresolved", candidates: [] })]);
    });

    it("finds a mention of the title in a note that does not link to it", () => {
        const current = note("c", "Quarterly budget", "Body");
        const other = note("o", "Other", "We reviewed the Quarterly budget today.");

        const { items } = collect(current, [current, other]);

        expect(items).toEqual([expect.objectContaining({ kind: "mention", mention: expect.objectContaining({ source: other, text: "Quarterly budget" }) })]);
    });

    it("keeps the order of the context pane: links, backlinks, unresolved, mentions", () => {
        const current = note("c", "Current note", "See [[Target note]] and [[Nowhere]].");
        const back = note("b", "Back", "Links to [[Current note]]");
        const mention = note("m", "Mention", "Talks about Current note without a link");

        const kinds = collect(current, [current, target, back, mention]).items.map((item) => item.kind);

        expect(kinds).toEqual(["outgoing", "incoming", "unresolved", "mention"]);
    });

    it("tells apart the files of the workspace that exist and the ones that do not", () => {
        mocks.electron = true;
        const reference = "[a file](a.md \"writeme-mention:file:a\")";
        const current = note("c", "Current", `${reference} and [gone](gone.md "writeme-mention:file:gone")`);
        const file = note("f", "A file", "x", { filePath: "/workspace/a.md" });

        const { items } = collect(current, [current, file], {
            directory: "/workspace",
            fileStatuses: { "/workspace\u0000a.md": "available", "/workspace\u0000gone.md": "missing" },
        });
        mocks.electron = false;

        expect(items.map((item) => item.kind)).toEqual(["file", "unresolved-file"]);
        expect(items[0]).toMatchObject({ note: file });
        expect(items[1]).toMatchObject({ status: "missing" });
    });
});

describe("repairs", () => {
    beforeEach(() => vi.clearAllMocks());

    const target = note("t", "Target note", "x");

    it("writes a link to the target in the form of the reference: wiki link, Markdown link or mention", () => {
        const [wiki] = extractNoteLinkReferences("[[Target note|label]]");
        const [markdown] = extractNoteLinkReferences("[the label](writeme-note://missing)");

        expect(replacementForReference(wiki!, target)).toContain("t");
        expect(replacementForReference(wiki!, target)).toMatch(/\[\[.*\|label\]\]/u);
        if (markdown) {expect(replacementForReference(markdown, target)).toContain("[the label](");}
    });

    it("repairs the reference in place, with the range of the reference", async () => {
        const current = note("c", "Current", "See [[Missing]].");
        const [reference] = extractNoteLinkReferences(current.content);

        await repairReference(current, reference!, target);

        expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ source: current, target, from: reference!.from, to: reference!.to }));
    });

    it("creates the missing note, and repairs a reference by id but not a link by name", async () => {
        mocks.createTarget.mockResolvedValue(target);
        const current = note("c", "Current", "See [[Missing]].");
        const [wiki] = extractNoteLinkReferences(current.content);

        expect(await createMissingNote(current, wiki!)).toBe(target);

        expect(mocks.createTarget).toHaveBeenCalledWith("Missing");
        expect(mocks.apply).not.toHaveBeenCalled();
        await createMissingNote(current, { ...wiki!, kind: "id", label: "A label" });
        expect(mocks.createTarget).toHaveBeenLastCalledWith("A label");
        expect(mocks.apply).toHaveBeenCalledOnce();
    });

    it("turns one mention into a link to the note", async () => {
        const source = note("o", "Other", "see Target note here");

        await linkMention({ source, text: "Target note", from: 4, to: 15, excerpt: "", candidates: [] }, target);

        expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ source, target, from: 4, to: 15, replacement: expect.stringContaining("Target note") }));
    });
});
