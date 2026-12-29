import { beforeEach, describe, expect, it, vi } from "vitest";
import { executeQuery } from "./views/engine";
import { parse } from "./views/parser";
import { parseFilterWords } from "./note-filter-words";

const mocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("@/store/repositories", () => ({ repositories: { views: { save: mocks.save } } }));

const { saveAsViewBlocker, saveFilterWordsAsView, viewQueryFromFilterWords } = await import("./save-view");

const row = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    title: id,
    tags: [],
    noteType: "note",
    filePath: null,
    updatedAt: new Date(2026, 5, 10, 15).toISOString(),
    ...extra,
});
const matching = (query: string, notes: Array<ReturnType<typeof row>>) =>
    executeQuery(parse(query), { notes: notes as never }).map((result) => result["notes.id"]);

describe("saveAsViewBlocker", () => {
    it("allows filters alone, and says why it cannot save anything else", () => {
        expect(saveAsViewBlocker(parseFilterWords("tag:work type:note"))).toBeNull();
        expect(saveAsViewBlocker(parseFilterWords("plan"))).toMatch(/Add a filter/u);
        expect(saveAsViewBlocker(parseFilterWords("plan tag:work"))).toMatch(/text cannot be saved/u);
        expect(saveAsViewBlocker(parseFilterWords(""))).toMatch(/Add a filter/u);
    });
});

describe("viewQueryFromFilterWords", () => {
    it("selects the notes that the filter words select", () => {
        const notes = [
            row("a", { tags: ["work"] }),
            row("b", { tags: ["home"] }),
            row("c", { tags: ["work"], noteType: "task" }),
        ];

        expect(matching(viewQueryFromFilterWords(parseFilterWords("tag:work")), notes)).toEqual(["a", "c"]);
        expect(matching(viewQueryFromFilterWords(parseFilterWords("tag:work type:note")), notes)).toEqual(["a"]);
    });

    it("holds the whole day of after and before", () => {
        const notes = [row("in", { updatedAt: new Date(2026, 5, 10, 23, 30).toISOString() }), row("out", { updatedAt: new Date(2026, 5, 11, 0, 30).toISOString() })];

        expect(matching(viewQueryFromFilterWords(parseFilterWords("after:2026-06-10 before:2026-06-10")), notes)).toEqual(["in"]);
    });

    it("selects the notes inside a folder, with either kind of separator", () => {
        const notes = [
            row("unix", { filePath: "/vault/projects/a.md" }),
            row("windows", { filePath: String.raw`C:\vault\projects\b.md` }),
            row("other", { filePath: "/vault/archive/c.md" }),
            row("none"),
        ];

        expect(matching(viewQueryFromFilterWords(parseFilterWords("in:projects")), notes)).toEqual(["unix", "windows"]);
        expect(matching(viewQueryFromFilterWords(parseFilterWords("in:projects tag:x")), notes)).toEqual([]);
    });
});

describe("saveFilterWordsAsView", () => {
    beforeEach(() => vi.clearAllMocks());

    it("saves a table View of the filters, newest first, with the name given", async () => {
        const view = await saveFilterWordsAsView("  Work notes ", parseFilterWords("tag:work"));

        expect(mocks.save).toHaveBeenCalledWith(view);
        expect(view).toMatchObject({ title: "Work notes", viewType: "table", sortField: "updatedAt", sortDirection: "DESC" });
        expect(view.query).toContain("work");
    });

    it("refuses text, no filters and no name, saving nothing", async () => {
        await expect(saveFilterWordsAsView("x", parseFilterWords("plan tag:a"))).rejects.toThrow(/text cannot be saved/u);
        await expect(saveFilterWordsAsView("x", parseFilterWords(""))).rejects.toThrow(/Add a filter/u);
        await expect(saveFilterWordsAsView("  ", parseFilterWords("tag:a"))).rejects.toThrow(/Name the View/u);
        expect(mocks.save).not.toHaveBeenCalled();
    });
});
