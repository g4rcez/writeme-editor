import { describe, expect, it } from "vitest";
import { groupTags } from "./note-tags";

const note = (id: string, title: string, filePath: string | null = null, deletedAt: Date | null = null) =>
    ({ id, title, filePath, deletedAt }) as never;

describe("groupTags", () => {
    const notes = [note("a", "Alpha"), note("b", "Beta", "/w/beta.md"), note("c", "Gamma"), note("d", "Deleted", null, new Date())];

    it("groups notes by tag, most used first, with ties by name", () => {
        const groups = groupTags(
            [
                { hashtag: "work", filename: "a" },
                { hashtag: "work", filename: "/w/beta.md" },
                { hashtag: "idea", filename: "Gamma" },
                { hashtag: "alpha", filename: "a" },
            ],
            notes,
        );

        expect(groups).toEqual([
            { tag: "work", noteIds: ["a", "b"] },
            { tag: "alpha", noteIds: ["a"] },
            { tag: "idea", noteIds: ["c"] },
        ]);
    });

    it("counts a note once for a tag, and leaves out notes that are gone or unknown", () => {
        const groups = groupTags(
            [
                { hashtag: "work", filename: "a" },
                { hashtag: "work", filename: "Alpha" },
                { hashtag: "gone", filename: "Deleted" },
                { hashtag: "gone", filename: "missing" },
            ],
            notes,
        );

        expect(groups).toEqual([{ tag: "work", noteIds: ["a"] }]);
    });

    it("gives nothing for no entries", () => {
        expect(groupTags([], notes)).toEqual([]);
    });
});
