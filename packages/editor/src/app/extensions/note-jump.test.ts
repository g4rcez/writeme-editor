import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import type { NoteJumpTarget } from "@/lib/note-jump";
import { findJumpRange, plainMarkdownLine } from "./note-jump";

const schema = new Schema({
    nodes: {
        doc: { content: "block+" },
        paragraph: { group: "block", content: "inline*" },
        heading: { group: "block", content: "inline*" },
        text: { group: "inline" },
        mention: { group: "inline", inline: true, atom: true },
    },
});

const doc = (...blocks: Array<string | Array<string | "@">>) =>
    schema.node(
        "doc",
        null,
        blocks.map((block) => {
            const parts = Array.isArray(block) ? block : [block];
            return schema.node(
                "paragraph",
                null,
                parts.map((part) => (part === "@" ? schema.node("mention") : schema.text(part))),
            );
        }),
    );

const target = (lineText: string, word: string, extra: Partial<NoteJumpTarget> = {}): NoteJumpTarget => {
    const start = lineText.toLowerCase().indexOf(word.toLowerCase());
    return {
        noteId: "n",
        line: 1,
        lineText,
        lineOffset: 0,
        start,
        end: start + word.length,
        caseSensitive: false,
        matchIndex: 0,
        ...extra,
    };
};

const textOf = (document: ReturnType<typeof doc>, range: { from: number; to: number } | null) =>
    range ? document.textBetween(range.from, range.to) : null;

describe("plainMarkdownLine", () => {
    it("removes the marks that the formatted editor does not show", () => {
        expect(plainMarkdownLine("## A **bold** [link](http://x.dev) `code`", false)).toBe("a bold link code");
        expect(plainMarkdownLine("- [x] done task", false)).toBe("done task");
        expect(plainMarkdownLine("3. third > item", false)).toBe("third > item");
        expect(plainMarkdownLine("> quoted [[Other note|label]]", false)).toBe("quoted label");
    });

    it("keeps case when asked", () => {
        expect(plainMarkdownLine("# Title", true)).toBe("Title");
    });
});

describe("findJumpRange", () => {
    it("selects the match in the block that reads like the line", () => {
        const document = doc("Plan the week", "buy milk and eggs");

        const range = findJumpRange(document, target("buy milk and eggs", "milk"));

        expect(textOf(document, range)).toBe("milk");
        expect(range!.from).toBeGreaterThan(14);
    });

    it("ignores case, and matches words inside Markdown marks", () => {
        const document = doc("A bold claim");

        expect(textOf(document, findJumpRange(document, target("A **bold** claim", "BOLD")))).toBe("bold");
    });

    it("picks the block of the line when the word is on several", () => {
        const document = doc("milk is good", "we need milk today");

        const range = findJumpRange(document, target("we need milk today", "milk"));

        expect(document.textBetween(0, range!.from)).toContain("we need");
    });

    it("picks by the order of matches when the same line is written twice", () => {
        const document = doc("same milk", "same milk", "same milk");

        const second = findJumpRange(document, target("same milk", "milk", { matchIndex: 1 }));
        const third = findJumpRange(document, target("same milk", "milk", { matchIndex: 2 }));

        expect(second!.from).toBeLessThan(third!.from);
        expect(document.textBetween(0, second!.from)).toBe("same milksame ");
    });

    it("falls back to the match of the same order when no block reads like the line", () => {
        const document = doc("first milk", "second milk");

        const range = findJumpRange(document, target("| table | milk |", "milk", { matchIndex: 1 }));

        expect(document.textBetween(0, range!.from)).toBe("first milksecond ");
    });

    it("keeps a mention inside a line from moving the selection", () => {
        const document = doc(["Ask ", "@", " about the milk run"]);

        expect(textOf(document, findJumpRange(document, target("Ask @ana about the milk run", "milk")))).toBe("milk");
    });

    it("finds a match that has Markdown marks in it by its plain text", () => {
        const document = doc("Two bold ideas");
        const line = "## Two **bold** ideas";

        const range = findJumpRange(document, { ...target(line, "Two"), start: 3, end: line.length });

        expect(textOf(document, range)).toBe("Two bold ideas");
    });

    it("finds nothing when the text is not there, or there is no match text", () => {
        const document = doc("nothing here");

        expect(findJumpRange(document, target("a needle", "needle"))).toBeNull();
        expect(findJumpRange(document, { ...target("a needle", "needle"), start: 2, end: 2 })).toBeNull();
    });

    it("matches case when the search did", () => {
        const document = doc("Milk and milk");

        const range = findJumpRange(document, target("Milk and milk", "milk", { caseSensitive: true, start: 9, end: 13 }));

        expect(range!.from).toBe(10);
    });
});
