/**
 * Search of the lines of a text. It runs both in the window and in the main process, so it imports nothing.
 * A user's regular expression must not freeze the app: patterns are limited, only the start of a line is searched, and
 * callers stop on a time budget.
 */

export type LineSearchOptions = {
    caseSensitive: boolean;
    wholeWord: boolean;
    regex: boolean;
};

export const DEFAULT_LINE_SEARCH_OPTIONS: LineSearchOptions = { caseSensitive: false, wholeWord: false, regex: false };

/** Longest part of a line that is searched. A longer line is searched up to here. */
export const MAX_SEARCHED_LINE_LENGTH = 1000;
/** Longest regular expression accepted. */
export const MAX_PATTERN_LENGTH = 200;
/** Lines kept per note. */
export const MAX_MATCHED_LINES_PER_NOTE = 100;
/** Matched lines in a whole search. */
export const LINE_SEARCH_RESULT_LIMIT = 1000;
/** Time that a whole search may take, after which it stops with what it has. */
export const LINE_SEARCH_TIME_BUDGET_MS = 15_000;
/** Characters of a matched line that are shown. */
export const MAX_SHOWN_LINE_LENGTH = 240;

export type LineRange = readonly [start: number, end: number];

export type LineMatch = {
    /** Line number, from 1. */
    line: number;
    /** The line, cut around the first match when it is long. */
    text: string;
    /** Where the query matches in `text`. */
    ranges: Array<LineRange>;
    /** How many matches of the note come before this line. */
    index: number;
    /** Where `text` starts in the whole line. */
    offset: number;
};

export type LineMatcher =
    | { ok: true; empty: boolean; find: (line: string) => Array<LineRange> }
    | { ok: false; error: string };

const escapeRegex = (value: string): string => value.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

/** A group that is repeated and holds a repeat, such as `(a+)+`, can take exponential time to fail. */
const NESTED_QUANTIFIER = /\((?:[^()\\]|\\.)*[*+](?:[^()\\]|\\.)*\)\s*(?:[*+]|\{\d+,\d*\})/u;
const REPEATED_ALTERNATION = /\((?:[^()\\]|\\.)*\|(?:[^()\\]|\\.)*\)\s*(?:[*+]|\{\d+,\d*\})/u;

const WORD_BEFORE = String.raw`(?<![\p{L}\p{N}_])`;
const WORD_AFTER = String.raw`(?![\p{L}\p{N}_])`;

export function compileLineMatcher(query: string, options: LineSearchOptions): LineMatcher {
    if (query.length === 0) {return { ok: true, empty: true, find: () => [] };}
    if (options.regex && query.length > MAX_PATTERN_LENGTH) {
        return { ok: false, error: `The expression is longer than ${MAX_PATTERN_LENGTH} characters.` };
    }
    if (options.regex && (NESTED_QUANTIFIER.test(query) || REPEATED_ALTERNATION.test(query))) {
        return { ok: false, error: "The expression repeats a repeated group, which could take too long. Simplify it." };
    }
    const source = options.regex ? query : escapeRegex(query);
    const body = options.wholeWord ? `${WORD_BEFORE}(?:${source})${WORD_AFTER}` : source;
    let expression: RegExp;
    try {
        expression = new RegExp(body, options.caseSensitive ? "gu" : "giu");
    } catch (error) {
        const reason = error instanceof Error ? error.message.replace(/^Invalid regular expression:\s*/u, "") : "";
        return { ok: false, error: `Invalid regular expression${reason ? `: ${reason}` : "."}` };
    }
    return {
        ok: true,
        empty: false,
        find: (line) => {
            const text = line.length > MAX_SEARCHED_LINE_LENGTH ? line.slice(0, MAX_SEARCHED_LINE_LENGTH) : line;
            const ranges: Array<LineRange> = [];
            expression.lastIndex = 0;
            for (let match = expression.exec(text); match; match = expression.exec(text)) {
                if (match[0].length === 0) {
                    expression.lastIndex += 1;
                    continue;
                }
                ranges.push([match.index, match.index + match[0].length]);
            }
            return ranges;
        },
    };
}

/** Cuts a long line to what is around its first match, and moves the ranges with it. */
export function clipLine(
    line: string,
    ranges: ReadonlyArray<LineRange>,
    max = MAX_SHOWN_LINE_LENGTH,
): { text: string; ranges: Array<LineRange>; offset: number } {
    if (line.length <= max) {return { text: line, ranges: [...ranges], offset: 0 };}
    const first = ranges[0]?.[0] ?? 0;
    const offset = Math.max(0, Math.min(line.length - max, first - Math.floor(max / 4)));
    const text = line.slice(offset, offset + max);
    const shifted = ranges
        .map(([start, end]) => [start - offset, Math.min(end - offset, max)] as const)
        .filter(([start, end]) => end > 0 && start < max)
        .map(([start, end]) => [Math.max(0, start), end] as const);
    return { text, ranges: shifted, offset };
}

export type NoteLineSearch = { matches: Array<LineMatch>; more: boolean };

/** The lines of a text that match, with the position of each match. `firstIndex` is how many matches came before. */
export function searchTextLines(text: string, matcher: LineMatcher, firstIndex = 0): NoteLineSearch {
    const matches: Array<LineMatch> = [];
    if (!matcher.ok || matcher.empty) {return { matches, more: false };}
    let index = firstIndex;
    const lines = text.split(/\r\n|\n|\r/u);
    for (const [position, line] of lines.entries()) {
        if (line.length === 0) {continue;}
        const ranges = matcher.find(line);
        if (ranges.length === 0) {continue;}
        if (matches.length >= MAX_MATCHED_LINES_PER_NOTE) {return { matches, more: true };}
        const clipped = clipLine(line, ranges);
        matches.push({ line: position + 1, index, ...clipped });
        index += ranges.length;
    }
    return { matches, more: false };
}
