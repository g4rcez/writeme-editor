import { markdownLineToPlainText } from "@/lib/markdown-text";

export type MarkdownHeading = {
    /** 1 to 6. */
    level: number;
    /** The heading as it reads, without Markdown marks. */
    text: string;
    /** From 1. */
    line: number;
    /** The line of the heading in the Markdown. */
    raw: string;
};

const ATX_HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/u;
const FENCE = /^ {0,3}(`{3,}|~{3,})/u;

/**
 * The headings of a Markdown text with the line of each, in order. Lines of the frontmatter and of fenced code blocks
 * are not headings, even when they start with `#`.
 */
export function extractMarkdownHeadings(markdown: string): Array<MarkdownHeading> {
    const lines = markdown.split(/\r\n|\n|\r/u);
    const headings: Array<MarkdownHeading> = [];
    let start = 0;
    if (/^﻿?---[ \t]*$/u.test(lines[0] ?? "")) {
        const end = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)[ \t]*$/u.test(line));
        if (end !== -1) {start = end + 1;}
    }
    let fence: { character: string; length: number } | null = null;
    for (let index = start; index < lines.length; index++) {
        const line = lines[index]!;
        const opening = FENCE.exec(line);
        if (opening) {
            const marker = opening[1]!;
            if (!fence) {fence = { character: marker[0]!, length: marker.length };}
            else if (marker[0] === fence.character && marker.length >= fence.length && line.trim() === marker) {fence = null;}
            continue;
        }
        if (fence) {continue;}
        const heading = ATX_HEADING.exec(line);
        if (!heading) {continue;}
        const text = markdownLineToPlainText(heading[2]!);
        if (text) {headings.push({ level: heading[1]!.length, text, line: index + 1, raw: line });}
    }
    return headings;
}
