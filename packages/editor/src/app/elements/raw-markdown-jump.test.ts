import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it } from "vitest";
import type { NoteJumpTarget } from "@/lib/note-jump";
import { jumpToMatch } from "./raw-markdown-jump";

const views: Array<EditorView> = [];
const view = (doc: string) => {
    const created = new EditorView({ state: EditorState.create({ doc }), parent: document.body });
    views.push(created);
    return created;
};
afterEach(() => views.splice(0).forEach((item) => item.destroy()));

const target = (line: number, lineText: string, word: string, extra: Partial<NoteJumpTarget> = {}): NoteJumpTarget => ({
    noteId: "n",
    line,
    lineText,
    lineOffset: 0,
    start: lineText.indexOf(word),
    end: lineText.indexOf(word) + word.length,
    caseSensitive: false,
    matchIndex: 0,
    ...extra,
});
const selected = (editor: EditorView) => {
    const { from, to } = editor.state.selection.main;
    return editor.state.sliceDoc(from, to);
};

describe("jumpToMatch", () => {
    it("selects the match on its line", () => {
        const editor = view("# Title\nfirst\nthe needle is here\nlast");

        expect(jumpToMatch(editor, target(3, "the needle is here", "needle"))).toBe(true);

        expect(selected(editor)).toBe("needle");
        expect(editor.state.selection.main.from).toBe(editor.state.doc.line(3).from + 4);
    });

    it("finds the match on a line that was cut for the search", () => {
        const text = `${"a".repeat(300)} needle ${"b".repeat(300)}`;
        const editor = view(`one\n${text}`);

        jumpToMatch(editor, target(2, text.slice(200, 450), "needle", { lineOffset: 200 }));

        expect(selected(editor)).toBe("needle");
    });

    it("looks for the match on the line when the line moved a little", () => {
        const editor = view("new first line\nthe needle is here");

        jumpToMatch(editor, target(2, "x needle y", "needle", { lineOffset: 0 }));

        expect(selected(editor)).toBe("needle");
    });

    it("selects the whole line when the text is gone", () => {
        const editor = view("a\nsomething else\nc");

        jumpToMatch(editor, target(2, "the needle is here", "needle"));

        expect(selected(editor)).toBe("something else");
    });

    it("stays within the note when the note got shorter, and waits for a note without text", () => {
        const editor = view("one\ntwo");

        expect(jumpToMatch(editor, target(99, "needle", "needle"))).toBe(true);
        expect(editor.state.doc.lineAt(editor.state.selection.main.from).number).toBe(2);
        expect(jumpToMatch(view(""), target(1, "needle", "needle"))).toBe(false);
    });

    it("matches case when the search did", () => {
        const editor = view("Needle and needle");

        jumpToMatch(editor, target(1, "Needle and needle", "needle", { caseSensitive: true, start: 11 , end: 17 }));

        expect(editor.state.selection.main.from).toBe(11);
    });
});
