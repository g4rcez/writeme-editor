import { describe, expect, it } from "vitest";
import {
    clipLine,
    compileLineMatcher,
    DEFAULT_LINE_SEARCH_OPTIONS as defaults,
    MAX_MATCHED_LINES_PER_NOTE,
    MAX_SEARCHED_LINE_LENGTH,
    MAX_SHOWN_LINE_LENGTH,
    searchTextLines,
} from "./line-search";

const find = (query: string, line: string, options = {}) => {
    const matcher = compileLineMatcher(query, { ...defaults, ...options });
    if (!matcher.ok) {throw new Error(matcher.error);}
    return matcher.find(line);
};

describe("compileLineMatcher", () => {
    it("finds text without case, and every match in a line", () => {
        expect(find("note", "Note one, a note, NOTE")).toEqual([
            [0, 4],
            [12, 16],
            [18, 22],
        ]);
    });

    it("takes the query as plain text unless it is a regular expression", () => {
        expect(find("a.b", "a.b axb")).toEqual([[0, 3]]);
        expect(find("a.b", "a.b axb", { regex: true })).toEqual([
            [0, 3],
            [4, 7],
        ]);
        expect(find("(", "f(x)")).toEqual([[1, 2]]);
    });

    it("can match case", () => {
        expect(find("Note", "note Note", { caseSensitive: true })).toEqual([[5, 9]]);
    });

    it("can match whole words, with letters of any language", () => {
        expect(find("cat", "cat concat cat_ cats cat.", { wholeWord: true })).toEqual([
            [0, 3],
            [21, 24],
        ]);
        expect(find("café", "café cafés", { wholeWord: true })).toEqual([[0, 4]]);
    });

    it("finds nothing for an empty query, and never loops on an empty match", () => {
        const empty = compileLineMatcher("", defaults);
        expect(empty).toMatchObject({ ok: true, empty: true });
        expect(find("a*", "baab", { regex: true })).toEqual([[1, 3]]);
        expect(find("x*", "abc", { regex: true })).toEqual([]);
    });

    it("tells why an expression is not valid", () => {
        const matcher = compileLineMatcher("a(", { ...defaults, regex: true });

        expect(matcher.ok).toBe(false);
        expect(matcher.ok ? "" : matcher.error).toMatch(/^Invalid regular expression: /u);
    });

    it("refuses expressions that can take exponential time", () => {
        for (const pattern of ["(a+)+$", "(a*)*b", "(x+x+)+y", "(a|aa)+$", "(.*a){5,}"]) {
            const matcher = compileLineMatcher(pattern, { ...defaults, regex: true });
            expect(matcher.ok, pattern).toBe(false);
        }
        expect(compileLineMatcher("a".repeat(300), { ...defaults, regex: true }).ok).toBe(false);
    });

    it("does not take long on a line made to hurt a simple pattern", () => {
        const started = Date.now();

        find("a.*b.*c", "a".repeat(MAX_SEARCHED_LINE_LENGTH * 20), { regex: true });

        expect(Date.now() - started).toBeLessThan(500);
    });

    it("searches only the start of a very long line", () => {
        const line = `${"x".repeat(MAX_SEARCHED_LINE_LENGTH)}needle`;

        expect(find("needle", line)).toEqual([]);
    });
});

describe("clipLine", () => {
    it("keeps a short line as it is", () => {
        expect(clipLine("short line", [[0, 5]])).toEqual({ text: "short line", ranges: [[0, 5]], offset: 0 });
    });

    it("cuts a long line around the first match and moves the ranges", () => {
        const line = `${"a".repeat(500)}needle${"b".repeat(500)}`;

        const clipped = clipLine(line, [[500, 506]]);

        expect(clipped.text).toHaveLength(MAX_SHOWN_LINE_LENGTH);
        const [start, end] = clipped.ranges[0]!;
        expect(clipped.text.slice(start, end)).toBe("needle");
        expect(clipped.offset + start).toBe(500);
    });

    it("drops matches that the cut leaves out", () => {
        const line = `needle${"a".repeat(600)}needle`;

        const clipped = clipLine(line, [
            [0, 6],
            [606, 612],
        ]);

        expect(clipped.ranges).toEqual([[0, 6]]);
    });
});

describe("searchTextLines", () => {
    const matcher = compileLineMatcher("todo", defaults);

    it("gives line numbers from 1 for any kind of line ending", () => {
        const result = searchTextLines("one\r\nTODO two\n\nthree todo\rfour", matcher);

        expect(result.matches.map((match) => match.line)).toEqual([2, 4]);
        expect(result.matches[0]).toMatchObject({ text: "TODO two", ranges: [[0, 4]] });
    });

    it("counts the matches that come before each line", () => {
        const result = searchTextLines("todo todo\nnothing\ntodo", matcher, 5);

        expect(result.matches.map((match) => match.index)).toEqual([5, 7]);
    });

    it("stops at the most lines a note can give, and says there are more", () => {
        const text = Array.from({ length: MAX_MATCHED_LINES_PER_NOTE + 20 }, () => "todo").join("\n");

        const result = searchTextLines(text, matcher);

        expect(result.matches).toHaveLength(MAX_MATCHED_LINES_PER_NOTE);
        expect(result.more).toBe(true);
    });

    it("finds nothing with an invalid matcher or an empty query", () => {
        expect(searchTextLines("todo", { ok: false, error: "x" }).matches).toEqual([]);
        expect(searchTextLines("todo", compileLineMatcher("", defaults)).matches).toEqual([]);
    });
});
