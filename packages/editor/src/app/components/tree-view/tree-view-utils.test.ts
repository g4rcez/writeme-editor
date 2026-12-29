import { describe, expect, it } from "vitest";
import { computeTreeGuides, treeGuideLeft, treeRowPadding } from "./tree-view-utils";

const depths = (...list: Array<number>) => list.map((depth) => ({ depth }));

describe("computeTreeGuides", () => {
    it("has no lines for the first level", () => {
        expect(computeTreeGuides(depths(0, 0))).toEqual([
            { ancestors: [], last: false },
            { ancestors: [], last: true },
        ]);
    });

    it("stops the line of a folder after its last row, and keeps it while more rows follow", () => {
        // docs, a, x, y, b, readme
        const guides = computeTreeGuides(depths(0, 1, 2, 2, 1, 0));
        expect(guides.map((guide) => guide.last)).toEqual([false, false, false, true, true, true]);
        // x and y sit under `a`, which has `b` below it: the line of `a` goes on past both of them
        expect(guides[2]?.ancestors).toEqual([true]);
        expect(guides[3]?.ancestors).toEqual([true]);
    });

    it("does not carry the line of a closed branch into the rows after it", () => {
        // a, a1, b, b1: the line of `a` ends at a1, so b1 has none of it
        const guides = computeTreeGuides(depths(0, 1, 0, 1));
        expect(guides[1]).toEqual({ ancestors: [], last: true });
        expect(guides[3]).toEqual({ ancestors: [], last: true });
    });

    it("gives a deep row one entry per level above its own", () => {
        const guides = computeTreeGuides(depths(0, 1, 2, 3));
        expect(guides[3]?.ancestors).toHaveLength(2);
        expect(guides[3]?.ancestors).toEqual([false, false]);
    });
});

describe("tree spacing", () => {
    it("puts the line of each level under the caret of its folder, one step in from the one before", () => {
        expect(treeGuideLeft(2) - treeGuideLeft(1)).toBe(treeRowPadding(1) - treeRowPadding(0));
        expect(treeGuideLeft(1)).toBeGreaterThan(treeRowPadding(0));
        expect(treeGuideLeft(1)).toBeLessThan(treeRowPadding(1));
    });
});
