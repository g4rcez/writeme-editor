import { describe, expect, it } from "vitest";
import { extractMarkdownHeadings } from "./markdown-headings";

describe("extractMarkdownHeadings", () => {
    it("lists the headings with their level and line", () => {
        const headings = extractMarkdownHeadings("# Title\n\ntext\n## Second part\n### Third");

        expect(headings.map(({ level, text, line }) => [level, text, line])).toEqual([
            [1, "Title", 1],
            [2, "Second part", 4],
            [3, "Third", 5],
        ]);
    });

    it("reads a heading as text, without its Markdown marks or closing hashes", () => {
        expect(extractMarkdownHeadings("## A **bold** [link](http://x.dev) `code` ##")[0]?.text).toBe("A bold link code");
    });

    it("skips frontmatter and fenced code, even when a line starts with a hash", () => {
        const markdown = ["---", "title: x", "# not a heading", "---", "# Real", "```sh", "# comment", "```", "~~~", "## also code", "~~~", "## After"].join("\n");

        expect(extractMarkdownHeadings(markdown).map((heading) => [heading.text, heading.line])).toEqual([
            ["Real", 5],
            ["After", 12],
        ]);
    });

    it("needs a space after the hashes and allows three spaces of indent", () => {
        expect(extractMarkdownHeadings("#tag\n   ## Indented\n    ## Code block").map((heading) => heading.text)).toEqual(["Indented"]);
    });

    it("keeps a longer fence open until a fence as long closes it", () => {
        const markdown = "````\n```\n# inside\n````\n# Outside";

        expect(extractMarkdownHeadings(markdown).map((heading) => heading.text)).toEqual(["Outside"]);
    });

    it("works with any line ending, and finds nothing in an empty note or an empty heading", () => {
        expect(extractMarkdownHeadings("# One\r\n## Two\r")).toHaveLength(2);
        expect(extractMarkdownHeadings("")).toEqual([]);
        expect(extractMarkdownHeadings("# \n#  ")).toEqual([]);
    });
});
