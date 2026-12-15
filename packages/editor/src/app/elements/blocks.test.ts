import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { createExtensions } from "../extensions";

const load = (markdown: string) => {
    const editor = new Editor({ content: "", extensions: createExtensions(() => "github-dark") });
    editor.commands.setContent(markdown);
    return editor;
};

const lines = (...all: Array<string>) => all.join("\n");

const TOGGLE = lines("<details>", "<summary>More & <b></summary>".replace("<b>", "less"), "", "Body **bold**", "", "- one", "  - nested", "", "```ts", "const a = 1;", "```", "", "</details>");

const COLUMNS = lines(
    '<div data-columns="2">',
    "",
    "<div data-column>",
    "",
    "Left",
    "",
    "</div>",
    "",
    "<div data-column>",
    "",
    ":::note",
    "Right",
    ":::",
    "",
    "</div>",
    "",
    "</div>",
);

describe("toggle and column blocks", () => {
    it.each([
        ["a toggle with lists and code", TOGGLE],
        ["an open toggle with a formatted title", lines("<details open>", "<summary><strong>Bold</strong> title</summary>", "", "Body", "", "</details>")],
        ["columns with a callout", COLUMNS],
        ["columns inside a toggle", lines("<details>", "<summary>T</summary>", "", COLUMNS, "", "</details>")],
    ])("keeps %s as written", (_, markdown) => {
        const editor = load(markdown);
        expect(editor.getMarkdown().trim()).toBe(markdown);
        editor.destroy();
    });

    it("reads a hand-written details element without blank lines", () => {
        const editor = load("<details><summary>Title</summary>Body text</details>\n\nAfter");
        const [toggle, after] = editor.getJSON().content!;
        expect(toggle!.type).toBe("toggle");
        expect(toggle!.content!.map((node) => node.type)).toEqual(["toggleSummary", "toggleContent"]);
        expect(editor.state.doc.firstChild!.lastChild!.textContent).toBe("Body text");
        expect(after!.type).toBe("paragraph");
        editor.destroy();
    });
});
