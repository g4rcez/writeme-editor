import { describe, expect, it } from "vitest";
import { hasFilterWords, matchesFilterWords, parseFilterWords } from "./note-filter-words";

const note = (extra: Partial<Parameters<typeof matchesFilterWords>[0]> = {}) => ({
    tags: ["Work", "idea"],
    noteType: "note" as never,
    filePath: "/vault/projects/alpha/plan.md",
    updatedAt: new Date(2026, 5, 10, 15, 30),
    ...extra,
});

describe("parseFilterWords", () => {
    it("takes the filter words out and keeps the rest as text", () => {
        const words = parseFilterWords("weekly tag:work type:note in:projects plan");

        expect(words).toMatchObject({ text: "weekly plan", tags: ["work"], type: "note", folder: "projects" });
        expect(hasFilterWords(words)).toBe(true);
    });

    it("reads a tag with a hash, and more than one tag", () => {
        expect(parseFilterWords("tag:#work tag:idea").tags).toEqual(["work", "idea"]);
    });

    it("reads dates as whole local days", () => {
        const words = parseFilterWords("after:2026-06-01 before:2026-06-10");

        expect(words.after).toEqual(new Date(2026, 5, 1));
        expect(words.before).toEqual(new Date(2026, 5, 11));
    });

    it("leaves a word that makes no sense in the text", () => {
        const words = parseFilterWords("after:2026-02-31 before:soon tag: plan");

        expect(words.text).toBe("after:2026-02-31 before:soon tag: plan");
        expect(hasFilterWords(words)).toBe(false);
    });

    it("reads sort: as an order, not as a filter", () => {
        const words = parseFilterWords("plan sort:Name tag:work");
        expect(words.sort).toBe("name");
        expect(words.text).toBe("plan");
        expect(words.active).toEqual(["tag:work"]);
        expect(parseFilterWords("sort:created").sort).toBe("created");
        expect(parseFilterWords("sort:edited").active).toEqual([]);
    });

    it("leaves a sort that does not exist in the text", () => {
        const words = parseFilterWords("sort:size notes");
        expect(words.sort).toBeNull();
        expect(words.text).toBe("sort:size notes");
    });

    it("has no filters for a plain search", () => {
        expect(hasFilterWords(parseFilterWords("weekly plan"))).toBe(false);
        expect(parseFilterWords("").text).toBe("");
    });
});

describe("matchesFilterWords", () => {
    it("passes every note when there are no filter words", () => {
        expect(matchesFilterWords(note(), parseFilterWords("anything"))).toBe(true);
    });

    it("checks tags without caring about case, and every tag must be there", () => {
        expect(matchesFilterWords(note(), parseFilterWords("tag:work"))).toBe(true);
        expect(matchesFilterWords(note(), parseFilterWords("tag:work tag:idea"))).toBe(true);
        expect(matchesFilterWords(note(), parseFilterWords("tag:work tag:other"))).toBe(false);
    });

    it("checks the type", () => {
        expect(matchesFilterWords(note(), parseFilterWords("type:note"))).toBe(true);
        expect(matchesFilterWords(note(), parseFilterWords("type:task"))).toBe(false);
    });

    it("checks the folders of the path, not the file name", () => {
        expect(matchesFilterWords(note(), parseFilterWords("in:projects"))).toBe(true);
        expect(matchesFilterWords(note(), parseFilterWords("in:alpha"))).toBe(true);
        expect(matchesFilterWords(note(), parseFilterWords("in:plan.md"))).toBe(false);
        expect(matchesFilterWords(note({ filePath: null }), parseFilterWords("in:projects"))).toBe(false);
        expect(matchesFilterWords(note({ filePath: String.raw`C:\vault\projects\plan.md` }), parseFilterWords("in:projects"))).toBe(
            true,
        );
    });

    it("includes the whole day in after and before", () => {
        expect(matchesFilterWords(note(), parseFilterWords("after:2026-06-10"))).toBe(true);
        expect(matchesFilterWords(note(), parseFilterWords("before:2026-06-10"))).toBe(true);
        expect(matchesFilterWords(note(), parseFilterWords("after:2026-06-11"))).toBe(false);
        expect(matchesFilterWords(note(), parseFilterWords("before:2026-06-09"))).toBe(false);
    });
});
