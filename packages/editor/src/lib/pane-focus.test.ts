import { describe, expect, it } from "vitest";
import { type PaneRect, paneInDirection } from "./pane-focus";

const rect = (id: string, left: number, top: number, right: number, bottom: number): PaneRect => ({ id, left, top, right, bottom });

describe("paneInDirection", () => {
    // ┌────┬────┐
    // │ a  │ b  │
    // │    ├────┤
    // │    │ c  │
    // └────┴────┘
    const layout = [rect("a", 0, 0, 500, 600), rect("b", 500, 0, 1000, 300), rect("c", 500, 300, 1000, 600)];

    it("goes by where the splits are on the screen, not by the order they were made in", () => {
        expect(paneInDirection(layout, "a", "right")).toBe("b");
        expect(paneInDirection(layout, "b", "down")).toBe("c");
        expect(paneInDirection(layout, "c", "up")).toBe("b");
        expect(paneInDirection(layout, "c", "left")).toBe("a");
        expect(paneInDirection(layout, "b", "left")).toBe("a");
        expect(paneInDirection([...layout].reverse(), "a", "right")).toBe("b");
    });

    it("stays where it is when nothing lies that way", () => {
        expect(paneInDirection(layout, "a", "left")).toBeNull();
        expect(paneInDirection(layout, "a", "up")).toBeNull();
        expect(paneInDirection(layout, "b", "up")).toBeNull();
        expect(paneInDirection(layout, "c", "right")).toBeNull();
    });

    it("chooses the split that shares more of the edge when two are equally near", () => {
        const wide = [rect("a", 0, 0, 500, 600), rect("small", 500, 0, 1000, 100), rect("big", 500, 100, 1000, 600)];

        expect(paneInDirection(wide, "a", "right")).toBe("big");
    });

    it("chooses the nearer split when two lie that way", () => {
        const row = [rect("a", 0, 0, 300, 600), rect("b", 300, 0, 600, 600), rect("c", 600, 0, 900, 600)];

        expect(paneInDirection(row, "a", "right")).toBe("b");
        expect(paneInDirection(row, "c", "left")).toBe("b");
    });

    it("does not count a split that only touches at a corner", () => {
        const corner = [rect("a", 0, 0, 500, 500), rect("b", 500, 500, 1000, 1000)];

        expect(paneInDirection(corner, "a", "right")).toBeNull();
        expect(paneInDirection(corner, "a", "down")).toBeNull();
    });

    it("returns nothing for a split that is not on the screen", () => {
        expect(paneInDirection(layout, "missing", "right")).toBeNull();
    });
});
