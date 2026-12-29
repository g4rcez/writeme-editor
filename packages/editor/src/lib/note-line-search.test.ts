import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LINE_SEARCH_OPTIONS, LINE_SEARCH_RESULT_LIMIT } from "@/lib/line-search";
import { Note, NoteType, toNoteStub } from "@/store/note";
import type { LineSearchEvent } from "@/types/tree";

const mocks = vi.hoisted(() => ({
    notes: [] as Array<unknown>,
    directory: null as string | null,
    electron: false,
    ensure: vi.fn(async (_ids?: ReadonlyArray<string>) => undefined),
}));

vi.mock("@/lib/is-electron", () => ({ isElectron: () => mocks.electron }));
vi.mock("@/lib/note-contents", () => ({ ensureNoteContents: mocks.ensure }));
vi.mock("@/store/global.store", () => ({ globalState: () => ({ notes: mocks.notes, directory: mocks.directory }) }));

const { searchNoteLines } = await import("./note-line-search");

const note = (title: string, content: string, extra: Partial<Note> = {}): Note =>
    Note.parse({ id: title.toLowerCase().replaceAll(" ", "-"), title, content, ...extra });

async function search(query: string, options = {}, signal = new AbortController().signal) {
    const hits: Array<Awaited<ReturnType<typeof collect>>[number]> = [];
    const summary = await searchNoteLines({
        query,
        signal,
        options: { ...DEFAULT_LINE_SEARCH_OPTIONS, ...options },
        onBatch: (batch) => hits.push(...batch),
    });
    return { hits, summary };
}
const collect = async () => [] as Array<import("./note-line-search").NoteLineHit>;

type Api = {
    startLineSearch: ReturnType<typeof vi.fn>;
    cancelLineSearch: ReturnType<typeof vi.fn>;
    onLineSearchEvent: ReturnType<typeof vi.fn>;
    emit: (event: LineSearchEvent) => void;
};

function installElectron(): Api {
    let listener: (event: LineSearchEvent) => void = () => undefined;
    const api: Api = {
        startLineSearch: vi.fn(async () => ({ success: true })),
        cancelLineSearch: vi.fn(async () => ({ success: true })),
        onLineSearchEvent: vi.fn((callback: (event: LineSearchEvent) => void) => {
            listener = callback;
            return () => undefined;
        }),
        emit: (event) => listener(event),
    };
    mocks.electron = true;
    (window as unknown as { electronAPI: unknown }).electronAPI = { fs: api };
    return api;
}

describe("searchNoteLines in the window", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.electron = false;
        mocks.directory = null;
        mocks.notes = [];
    });

    it("loads every note, then lists the lines that match with their position", async () => {
        mocks.notes = [note("Plan", "# Plan\nbuy milk\nMILK again"), note("Other", "nothing")];

        const { hits, summary } = await search("milk");

        expect(mocks.ensure).toHaveBeenCalledWith();
        expect(summary).toEqual({ truncated: false });
        expect(hits.map((hit) => [hit.noteId, hit.line, hit.ranges, hit.matchIndex])).toEqual([
            ["plan", 2, [[4, 8]], 0],
            ["plan", 3, [[0, 4]], 1],
        ]);
    });

    it("leaves out templates, notes in the Trash, and notes that hold data instead of text", async () => {
        mocks.notes = [
            note("Template", "needle", { noteType: NoteType.template }),
            note("Gone", "needle", { deletedAt: new Date() } as never),
            note("Drawing", "needle", { noteType: NoteType.excalidraw }),
            note("Board", "needle", { noteType: NoteType.task }),
            note("Quick", "needle", { noteType: NoteType.quick }),
        ];

        const { hits } = await search("needle");

        expect(hits.map((hit) => hit.noteId)).toEqual(["quick"]);
    });

    it("tells an invalid expression apart from no results, and reads no notes for it", async () => {
        const { hits, summary } = await search("(", { regex: true });

        expect(hits).toEqual([]);
        expect(summary.error).toMatch(/^Invalid regular expression/u);
        expect(mocks.ensure).not.toHaveBeenCalled();
    });

    it("does nothing for an empty query", async () => {
        mocks.notes = [note("Plan", "milk")];

        expect((await search("")).hits).toEqual([]);
        expect(mocks.ensure).not.toHaveBeenCalled();
    });

    it("stops at the limit of lines and says the list is cut", async () => {
        mocks.notes = Array.from({ length: 30 }, (_, index) => note(`N${index}`, Array.from({ length: 60 }, () => "needle").join("\n")));

        const { hits, summary } = await search("needle");

        expect(hits).toHaveLength(LINE_SEARCH_RESULT_LIMIT);
        expect(summary.truncated).toBe(true);
    });

    it("sends nothing once it is cancelled", async () => {
        mocks.notes = Array.from({ length: 200 }, (_, index) => note(`N${index}`, "needle"));
        const controller = new AbortController();
        const hits: Array<unknown> = [];

        await searchNoteLines({
            query: "needle",
            signal: controller.signal,
            options: DEFAULT_LINE_SEARCH_OPTIONS,
            onBatch: (batch) => {
                hits.push(...batch);
                controller.abort();
            },
        });

        expect(hits).toHaveLength(1);
    });
});

describe("searchNoteLines in a folder workspace on desktop", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.directory = "/workspace";
    });

    it("asks the main process for the folder and reads only notes that have no file", async () => {
        const api = installElectron();
        mocks.notes = [
            toNoteStub({ id: "a", title: "A", filePath: "/workspace/a.md" }),
            toNoteStub({ id: "db", title: "Database note" }),
        ];

        const pending = search("needle", { wholeWord: true });
        await vi.waitFor(() => expect(api.startLineSearch).toHaveBeenCalled());

        expect(mocks.ensure).toHaveBeenCalledWith(["db"]);
        expect(api.startLineSearch).toHaveBeenCalledWith({
            rootPath: "/workspace",
            query: "needle",
            requestId: expect.any(String),
            options: { caseSensitive: false, wholeWord: true, regex: false },
        });
        api.emit({ requestId: api.startLineSearch.mock.calls[0]![0].requestId, type: "complete", truncated: false });
        await pending;
    });

    it("maps the files of a batch to their notes, and ignores files that are not notes", async () => {
        const api = installElectron();
        mocks.notes = [toNoteStub({ id: "a", title: "A", filePath: "/workspace/a.md" })];

        const pending = search("needle");
        await vi.waitFor(() => expect(api.startLineSearch).toHaveBeenCalled());
        const requestId = api.startLineSearch.mock.calls[0]![0].requestId;
        const match = { line: 3, text: "a needle", ranges: [[2, 8] as const], index: 0, offset: 0 };
        api.emit({ requestId, type: "batch", files: [
            { path: "/workspace/a.md", relativePath: "a.md", matches: [match], more: false },
            { path: "/workspace/unknown.md", relativePath: "unknown.md", matches: [match], more: false },
        ] });
        api.emit({ requestId: "someone-else", type: "batch", files: [{ path: "/workspace/a.md", relativePath: "a.md", matches: [match], more: false }] });
        api.emit({ requestId, type: "complete", truncated: true });
        const { hits, summary } = await pending;

        expect(hits).toEqual([expect.objectContaining({ noteId: "a", line: 3, path: "/workspace/a.md" })]);
        expect(summary.truncated).toBe(true);
    });

    it("searches in the window a note whose content is already loaded, and lets it win over its file", async () => {
        const api = installElectron();
        mocks.notes = [
            note("Edited", "line one\nneedle in unsaved text", { filePath: "/workspace/edited.md" }),
            toNoteStub({ id: "other", title: "Other", filePath: "/workspace/other.md" }),
        ];

        const pending = search("needle");
        await vi.waitFor(() => expect(api.startLineSearch).toHaveBeenCalled());
        const requestId = api.startLineSearch.mock.calls[0]![0].requestId;
        const match = { line: 1, text: "needle on disk", ranges: [[0, 6] as const], index: 0, offset: 0 };
        api.emit({ requestId, type: "batch", files: [
            { path: "/workspace/edited.md", relativePath: "edited.md", matches: [match], more: false },
            { path: "/workspace/other.md", relativePath: "other.md", matches: [match], more: false },
        ] });
        api.emit({ requestId, type: "complete", truncated: false });
        const { hits } = await pending;

        expect(hits.map((hit) => [hit.noteId, hit.line, hit.text])).toEqual([
            ["edited", 2, "needle in unsaved text"],
            ["other", 1, "needle on disk"],
        ]);
    });

    it("cancels the search of the main process when it is cancelled, and stops listening", async () => {
        const api = installElectron();
        mocks.notes = [toNoteStub({ id: "a", title: "A", filePath: "/workspace/a.md" })];
        const controller = new AbortController();

        const pending = search("needle", {}, controller.signal);
        await vi.waitFor(() => expect(api.startLineSearch).toHaveBeenCalled());
        controller.abort();
        await pending;

        expect(api.cancelLineSearch).toHaveBeenCalledWith(api.startLineSearch.mock.calls[0]![0].requestId);
    });

    it("reports a refused search and an error of the main process", async () => {
        const api = installElectron();
        mocks.notes = [toNoteStub({ id: "a", title: "A", filePath: "/workspace/a.md" })];
        api.startLineSearch.mockResolvedValueOnce({ success: false, error: "Access to the folder is not allowed" });

        expect((await search("needle")).summary.error).toBe("Access to the folder is not allowed");

        const pending = search("needle");
        await vi.waitFor(() => expect(api.startLineSearch).toHaveBeenCalledTimes(2));
        api.emit({ requestId: api.startLineSearch.mock.calls[1]![0].requestId, type: "error", error: "Disk failed" });
        expect((await pending).summary.error).toBe("Disk failed");
    });
});
