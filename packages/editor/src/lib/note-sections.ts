const FRONTMATTER = /^﻿?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;
const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/u;
const LIST_ITEM = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]/u;
const FENCE = /^[ \t]{0,3}(`{3,}|~{3,})/u;

export const stripFrontmatter = (markdown: string): string => markdown.replace(FRONTMATTER, "");

/** Heading text as a reader sees it, to compare a `#Heading` link with a heading. */
export function normalizeHeading(text: string): string {
    return text
        .replaceAll(/!?\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
        .replaceAll(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replaceAll(/[*_`~=]/g, "")
        .replaceAll(/\s+/g, " ")
        .trim()
        .normalize("NFC")
        .toLowerCase();
}

/** True for each line that belongs to a fenced code block, fences included. */
function fencedLines(lines: ReadonlyArray<string>): Array<boolean> {
    let fence: string | null = null;
    return lines.map((line) => {
        const marker = FENCE.exec(line)?.[1];
        if (fence) {
            if (marker?.startsWith(fence) && line.trim() === marker) {fence = null;}
            return true;
        }
        fence = marker ?? null;
        return Boolean(marker);
    });
}

function headingSection(lines: Array<string>, fenced: Array<boolean>, names: Array<string>): string | null {
    let start = -1;
    let level = 0;
    for (const name of names) {
        const wanted = normalizeHeading(name);
        start = lines.findIndex((line, index) => {
            if (index <= start || fenced[index]) {return false;}
            const match = HEADING.exec(line);
            return match !== null && normalizeHeading(match[2]!) === wanted;
        });
        if (start < 0) {return null;}
        level = HEADING.exec(lines[start]!)![1]!.length;
    }
    const end = lines.findIndex((line, index) => {
        const match = index > start && !fenced[index] ? HEADING.exec(line) : null;
        return match !== null && match[1]!.length <= level;
    });
    return lines.slice(start, end < 0 ? undefined : end).join("\n");
}

const isBoundary = (line: string | undefined): boolean =>
    line === undefined || line.trim() === "" || HEADING.test(line) || LIST_ITEM.test(line);

/** The block that ends before line `end`, skipping the blank lines in between. */
function previousBlock(lines: Array<string>, fenced: Array<boolean>, end: number): string | null {
    let last = end - 1;
    while (last >= 0 && lines[last]!.trim() === "") {last--;}
    if (last < 0) {return null;}
    let first = last;
    while (first > 0 && (fenced[last] ? fenced[first - 1] : lines[first - 1]!.trim() !== "")) {first--;}
    return lines.slice(first, last + 1).join("\n");
}

function blockSection(lines: Array<string>, fenced: Array<boolean>, id: string): string | null {
    const marker = new RegExp(`(^|[ \\t])\\^${id.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}[ \\t]*$`, "u");
    const at = lines.findIndex((line, index) => !fenced[index] && marker.test(line));
    if (at < 0) {return null;}
    const unmarked = lines[at]!.replace(marker, "");
    // A marker alone on its line names the block above it, as after a table or a code block.
    if (unmarked.trim() === "") {return previousBlock(lines, fenced, at);}

    const item = LIST_ITEM.exec(unmarked);
    if (item) {
        const indent = item[1]!.length;
        let end = at + 1;
        while (end < lines.length && lines[end]!.trim() !== "" && /^[ \t]*/.exec(lines[end]!)![0].length > indent) {end++;}
        return [unmarked, ...lines.slice(at + 1, end)].map((line) => line.slice(indent)).join("\n");
    }

    let first = at;
    while (!LIST_ITEM.test(lines[first]!) && !isBoundary(lines[first - 1])) {first--;}
    let end = at + 1;
    while (!isBoundary(lines[end])) {end++;}
    return [...lines.slice(first, at), unmarked, ...lines.slice(at + 1, end)].join("\n");
}

/**
 * The part of a note that a link's subpath names: `#Heading` (or `#Parent#Child`), `#^block` or `^block`. Without a
 * subpath it is the whole note. Returns null when the note has no such part.
 */
export function extractSection(markdown: string, subpath: string | null | undefined): string | null {
    const section = rawSection(markdown, subpath);
    return section === null ? null : withoutBlockIds(section);
}

/** `^id` markers name a block for links; a reader has no use for them. */
function withoutBlockIds(markdown: string): string {
    const lines = markdown.split(/\r?\n/);
    const fenced = fencedLines(lines);
    return lines.map((line, index) => (fenced[index] ? line : line.replace(/(^|[ \t])\^[\p{L}\p{N}-]+[ \t]*$/u, ""))).join("\n");
}

function rawSection(markdown: string, subpath: string | null | undefined): string | null {
    const body = stripFrontmatter(markdown);
    if (!subpath) {return body;}
    const lines = body.split(/\r?\n/);
    const fenced = fencedLines(lines);
    const block = /^#?\^(.+)$/u.exec(subpath);
    if (block) {return blockSection(lines, fenced, block[1]!.trim());}
    const names = subpath.split("#").filter((name) => name.trim() !== "");
    return names.length === 0 ? body : headingSection(lines, fenced, names);
}
