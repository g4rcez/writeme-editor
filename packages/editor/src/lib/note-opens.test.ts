import { beforeEach, describe, expect, it } from "vitest";
import { noteOpenScore, noteOpensKey, readNoteOpens, recordNoteOpen } from "./note-opens";

const DAY = 86_400_000;

describe("note opens", () => {
    beforeEach(() => localStorage.clear());

    it("counts each open and remembers the last", () => {
        recordNoteOpen("ws", "a", 1000);
        const opens = recordNoteOpen("ws", "a", 2000);

        expect(opens.a).toEqual({ count: 2, last: 2000 });
        expect(readNoteOpens("ws")).toEqual(opens);
    });

    it("keeps one workspace apart from another", () => {
        recordNoteOpen("one", "a", 1000);

        expect(readNoteOpens("two")).toEqual({});
    });

    it("keeps only the notes opened most recently", () => {
        const stored = Object.fromEntries(Array.from({ length: 2000 }, (_, index) => [`n${index}`, { count: 1, last: index }]));
        localStorage.setItem(noteOpensKey("ws"), JSON.stringify(stored));

        for (let index = 2000; index < 2005; index++) {recordNoteOpen("ws", `n${index}`, index);}

        const opens = readNoteOpens("ws");
        expect(Object.keys(opens)).toHaveLength(2000);
        expect(opens.n2004).toBeDefined();
        expect(opens.n0).toBeUndefined();
        expect(opens.n4).toBeUndefined();
        expect(opens.n5).toBeDefined();
    });

    it("starts again from stored data that is damaged", () => {
        localStorage.setItem(noteOpensKey("ws"), "{not json");
        expect(readNoteOpens("ws")).toEqual({});
        localStorage.setItem(noteOpensKey("ws"), JSON.stringify({ a: { count: "x" }, b: { count: 1, last: 5 } }));
        expect(readNoteOpens("ws")).toEqual({ b: { count: 1, last: 5 } });
    });

    it("scores a note nobody opened as zero, and recent and frequent notes higher", () => {
        const now = 100 * DAY;

        expect(noteOpenScore(undefined, now)).toBe(0);
        expect(noteOpenScore({ count: 1, last: now }, now)).toBeGreaterThan(noteOpenScore({ count: 1, last: now - 30 * DAY }, now));
        expect(noteOpenScore({ count: 10, last: now - DAY }, now)).toBeGreaterThan(noteOpenScore({ count: 1, last: now - DAY }, now));
    });
});
