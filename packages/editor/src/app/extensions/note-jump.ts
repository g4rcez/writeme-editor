import type { Node as ProseNode } from "@tiptap/pm/model";
import type { NoteJumpTarget } from "@/lib/note-jump";

export type JumpRange = { from: number; to: number };

/** The text of a Markdown line as it reads in the formatted editor, without the marks that Markdown adds. */
export function plainMarkdownLine(line: string, caseSensitive: boolean): string {
    const plain = line
        .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)+/u, "")
        .replaceAll(/!?\[([^\]]*)\]\([^)]*\)/gu, "$1")
        .replaceAll(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/gu, (_all, target: string, label?: string) => label ?? target)
        .replaceAll(/(\*\*|__|~~|`|==)/gu, "")
        .replaceAll(/\s+/gu, " ")
        .trim();
    return caseSensitive ? plain : plain.toLowerCase();
}

type Block = { start: number; text: string };

function textBlocks(doc: ProseNode): Array<Block> {
    const blocks: Array<Block> = [];
    doc.descendants((node, pos) => {
        if (!node.isTextblock) {return true;}
        // An atom inside a line, such as a mention, is one character here and one position in the document.
        blocks.push({ start: pos + 1, text: node.textBetween(0, node.content.size, undefined, "￼") });
        return false;
    });
    return blocks;
}

/**
 * Finds the match of a search in the formatted document. A line of Markdown does not map to a position, so it looks for
 * the text block that reads like the line, then for the match inside it. If no block reads like the line, it takes the
 * match that has the same place in the order of matches as in the Markdown.
 */
export function findJumpRange(doc: ProseNode, target: NoteJumpTarget): JumpRange | null {
    const matchText = target.lineText.slice(target.start, target.end);
    if (!matchText) {return null;}
    const compare = (value: string): string => (target.caseSensitive ? value : value.toLowerCase());
    const needle = compare(matchText);
    const wanted = plainMarkdownLine(target.lineText, target.caseSensitive);

    const blocks = textBlocks(doc);
    const occurrences = (text: string): Array<JumpRange & { block: Block }> => {
        const found: Array<JumpRange & { block: Block }> = [];
        for (const block of blocks) {
            const haystack = compare(block.text);
            for (let at = haystack.indexOf(text); at !== -1; at = haystack.indexOf(text, at + text.length)) {
                found.push({ block, from: block.start + at, to: block.start + at + text.length });
            }
        }
        return found;
    };
    let all = occurrences(needle);
    // Marks in the match, such as the bold in a heading, are not in the formatted text.
    if (all.length === 0) {
        const plain = compare(plainMarkdownLine(matchText, target.caseSensitive));
        all = plain && plain !== needle ? occurrences(plain) : [];
    }
    if (all.length === 0) {return null;}

    const sameLine = all.filter((match) => plainMarkdownLine(match.block.text, target.caseSensitive) === wanted);
    const pool = sameLine.length > 0 ? sameLine : all;
    const byOrder = all[target.matchIndex];
    const chosen = byOrder && pool.includes(byOrder) ? byOrder : pool[0]!;
    return { from: chosen.from, to: chosen.to };
}
