import { extractMarkdownHeadings } from "@/lib/markdown-headings";
import { openNoteAtLine } from "../open-note";
import type { PickerItem, PickerSource } from "../types";
import { fuzzyFilter } from "./fuzzy-filter";

export const headingsSource: PickerSource = {
    id: "headings",
    label: "Headings",
    dialogName: "Headings of this note",
    placeholder: "Jump to a heading…",
    empty: (_query, env) => (env.note ? "This note has no headings." : "Open a note to list its headings."),
    items(query, env) {
        const note = env.note;
        if (!note) {return [];}
        const { navigate } = env.commandContext;
        const items: Array<PickerItem> = extractMarkdownHeadings(note.content).map((heading) => {
            // From the first character after the hashes to the end, without closing hashes.
            const start = Math.max(0, heading.raw.search(/[^#\s]/u));
            const end = heading.raw.replace(/[ \t]+#+[ \t]*$/u, "").trimEnd().length;
            return {
                note,
                id: `heading:${heading.line}`,
                title: heading.text,
                tag: `H${heading.level}`,
                previewLine: heading.line,
                // Deeper headings are shown further in, so the list reads like the outline of the note.
                indent: heading.level - 1,
                run: ({ split }) =>
                    openNoteAtLine(
                        {
                            noteId: note.id,
                            line: heading.line,
                            lineText: heading.raw,
                            lineOffset: 0,
                            start,
                            end,
                            caseSensitive: true,
                            matchIndex: 0,
                        },
                        navigate,
                        { split },
                    ),
            };
        });
        return fuzzyFilter(items, query);
    },
};
