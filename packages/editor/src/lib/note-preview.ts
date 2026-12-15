import { type Editor, getHTMLFromFragment } from "@tiptap/core";
import { DOMParser as ProseMirrorParser } from "@tiptap/pm/model";
import type { Note } from "@/store/note";
import { isNoteStub } from "@/store/note";
import { findCompatibleNote } from "./note-lookup";
import { extractSection, stripFrontmatter } from "./note-sections";
import { formatObsidianLink } from "./obsidian-links";

const MAX_DEPTH = 2;

/** Markdown as static HTML. It goes through the editor schema, so nothing the schema does not know survives. */
export function renderMarkdownHtml(editor: Editor, markdown: string): string {
    const parser = (editor.storage as { markdown?: { parser?: { parse: (content: string) => string } } }).markdown?.parser;
    if (!parser) {return "";}
    const body = new DOMParser().parseFromString(parser.parse(stripFrontmatter(markdown)), "text/html").body;
    const doc = ProseMirrorParser.fromSchema(editor.schema).parse(body);
    return getHTMLFromFragment(doc.content, editor.schema);
}

export function findEmbedTarget(notes: ReadonlyArray<Note>, target: string): Note | undefined {
    return target ? findCompatibleNote(notes, { label: target, target }) : undefined;
}

export type NotePreview = {
    html: string | null;
    /** Notes that the preview needs and that are listed without content. */
    stubs: Array<string>;
};

export const embedKey = (noteId: string, subpath: string | null): string => `${noteId}${subpath ?? ""}`;

/** The preview of a note or of one of its sections, with the embeds inside it. `seen` stops cycles. */
export function renderNotePreview(
    editor: Editor,
    notes: ReadonlyArray<Note>,
    note: Note,
    subpath: string | null,
    seen: ReadonlySet<string> = new Set(),
    depth = 0,
): NotePreview {
    if (isNoteStub(note)) {return { html: null, stubs: [note.id] };}
    const section = extractSection(note.content, subpath);
    if (section === null) {return { html: null, stubs: [] };}
    const body = new DOMParser().parseFromString(renderMarkdownHtml(editor, section), "text/html").body;
    const stubs: Array<string> = [];
    const visited = new Set([...seen, embedKey(note.id, subpath)]);
    for (const element of body.querySelectorAll<HTMLElement>("div[data-note-embed]")) {
        const target = element.getAttribute("data-target") ?? "";
        const nestedSubpath = element.getAttribute("data-subpath");
        const nested = findEmbedTarget(notes, target);
        if (nested && depth < MAX_DEPTH && !visited.has(embedKey(nested.id, nestedSubpath))) {
            const preview = renderNotePreview(editor, notes, nested, nestedSubpath, visited, depth + 1);
            stubs.push(...preview.stubs);
            if (preview.html !== null) {
                element.innerHTML = preview.html;
                continue;
            }
        }
        element.textContent = formatObsidianLink({ embed: true, target, subpath: nestedSubpath });
    }
    return { html: body.innerHTML, stubs };
}
