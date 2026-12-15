import { describe, expect, it } from "vitest";
import { matchPositions } from "./note-search";

describe("matchPositions", () => {
    it("marks a run of the query where there is one", () => {
        expect(matchPositions("plan", "Weekly plan review")).toEqual([7, 8, 9, 10]);
    });

    it("marks the letters in order when they are scattered", () => {
        expect(matchPositions("wpr", "Weekly plan review")).toEqual([0, 7, 12]);
    });

    it("ignores case, accents and spaces in the query", () => {
        expect(matchPositions("CAFE", "Un café noir")).toEqual([3, 4, 5, 6]);
        expect(matchPositions("a b", "ab")).toEqual([0, 1]);
    });

    it("counts code points, so an emoji is one position", () => {
        expect(matchPositions("note", "📝 note")).toEqual([2, 3, 4, 5]);
    });

    it("finds nothing when a letter is missing, or the query is empty", () => {
        expect(matchPositions("xyz", "Weekly plan")).toEqual([]);
        expect(matchPositions("  ", "Weekly plan")).toEqual([]);
        expect(matchPositions("", "Weekly plan")).toEqual([]);
    });
});
