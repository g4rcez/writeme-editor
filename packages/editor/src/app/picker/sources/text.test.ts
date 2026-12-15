import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LINE_SEARCH_OPTIONS } from "@/lib/line-search";
import type { NoteLineHit, NoteLineSearchSummary } from "@/lib/note-line-search";
import { Note } from "@/store/note";
import type { StreamUpdate } from "../types";

const mocks = vi.hoisted(() => ({
    search: vi.fn(),
    openAtHit: vi.fn(),
    navigate: vi.fn(),
}));

vi.mock("@/lib/note-line-search", () => ({ searchNoteLines: mocks.search }));
vi.mock("../open-note", () => ({ openNoteAtHit: mocks.openAtHit }));

const { groupHits, textSource } = await import("./text");

const hit = (noteId: string, line: number, text: string, extra: Partial<NoteLineHit> = {}): NoteLineHit => ({
    noteId,
    title: noteId.toUpperCase(),
    line,
    text,
    ranges: [[text.indexOf("needle"), text.indexOf("needle") + 6]],
    matchIndex: 0,
    offset: 0,
    ...extra,
});
const env = (notes: Array<Note> = []) =>
    ({ notes, directory: null, commandContext: { navigate: mocks.navigate } }) as never;

describe("groupHits", () => {
    it("puts a title with the number of lines above the lines of each note, in the order notes were found", () => {
        const items = groupHits([hit("b", 3, "needle b3"), hit("a", 9, "needle a9"), hit("b", 1, "needle b1")], env(), false);

        expect(items.map((item) => [item.header ? "header" : "line", item.title, item.tag])).toEqual([
            ["header", "B", "2"],
            ["line", "needle b1", ":1"],
            ["line", "needle b3", ":3"],
            ["header", "A", "1"],
            ["line", "needle a9", ":9"],
        ]);
    });

    it("trims the indentation of a line and moves the highlighted ranges with it", () => {
        const [, line] = groupHits([hit("a", 1, "      a needle here")], env(), false);

        expect(line!.title).toBe("a needle here");
        expect(line!.highlight).toEqual([[2, 8]]);
        expect(line!.title.slice(2, 8)).toBe("needle");
    });

    it("gives a line the note, so it can be previewed and acted on", () => {
        const note = Note.parse({ id: "a", title: "A", content: "x" });

        const [, line] = groupHits([hit("a", 1, "needle")], env([note]), false);

        expect(line!.note).toBe(note);
        expect(line!.hit?.line).toBe(1);
    });

    it("opens the note at the line, in place or beside, with the case of the search", () => {
        const [, line] = groupHits([hit("a", 4, "needle")], env(), true);

        void line!.run({ split: false });
        void line!.run({ split: true });

        expect(mocks.openAtHit).toHaveBeenNthCalledWith(1, expect.objectContaining({ line: 4 }), true, mocks.navigate, { split: false });
        expect(mocks.openAtHit).toHaveBeenNthCalledWith(2, expect.anything(), true, mocks.navigate, { split: true });
    });
});

describe("textSource.stream", () => {
    beforeEach(() => vi.clearAllMocks());

    const run = (query: string, signal = new AbortController().signal) => {
        const updates: Array<StreamUpdate> = [];
        textSource.stream!(query, env(), DEFAULT_LINE_SEARCH_OPTIONS, signal, (update) => updates.push(update));
        return updates;
    };

    it("shows nothing for an empty search, without searching", () => {
        expect(run("  ")).toEqual([{ items: [], status: "idle" }]);
        expect(mocks.search).not.toHaveBeenCalled();
    });

    it("publishes what is found as it arrives, and when it ends", async () => {
        let finish: (summary: NoteLineSearchSummary) => void = () => undefined;
        mocks.search.mockImplementation(({ onBatch }) => {
            onBatch([hit("a", 1, "needle one")]);
            return new Promise((resolve) => (finish = resolve));
        });

        const updates = run("needle");
        expect(updates.at(-1)).toMatchObject({ status: "searching", summary: { lines: 1, notes: 1 } });

        finish({ truncated: false });
        await vi.waitFor(() => expect(updates.at(-1)?.status).toBe("done"));
        expect(updates.at(-1)?.message).toBeUndefined();
    });

    it("says when the list is cut", async () => {
        mocks.search.mockResolvedValue({ truncated: true });

        const updates = run("needle");
        await vi.waitFor(() => expect(updates.at(-1)?.status).toBe("done"));

        expect(updates.at(-1)?.message).toMatch(/Narrow the search/u);
    });

    it("shows why a search failed, from a message or from an error", async () => {
        mocks.search.mockResolvedValueOnce({ error: "Invalid regular expression: x", truncated: false });
        const first = run("(");
        await vi.waitFor(() => expect(first.at(-1)?.status).toBe("error"));
        expect(first.at(-1)?.message).toBe("Invalid regular expression: x");

        mocks.search.mockRejectedValueOnce(new Error("Disk failed"));
        const second = run("needle");
        await vi.waitFor(() => expect(second.at(-1)?.message).toBe("Disk failed"));
    });

    it("publishes nothing after it is cancelled", async () => {
        const controller = new AbortController();
        let finish: (summary: NoteLineSearchSummary) => void = () => undefined;
        mocks.search.mockImplementation(({ onBatch }) => new Promise((resolve) => {
            finish = (summary) => {
                onBatch([hit("a", 1, "needle")]);
                resolve(summary);
            };
        }));
        const updates = run("needle", controller.signal);
        const before = updates.length;

        controller.abort();
        finish({ truncated: false });
        await new Promise((resolve) => setTimeout(resolve, 10));

        expect(updates).toHaveLength(before);
    });
});
