import type { NavigateFunction } from "react-router-dom";
import { editorSearchGlobalRef } from "@/app/editor-global-ref";
import { YAML } from "@/lib/encoding";
import { exportFile } from "@/lib/export-file";
import { readPdfAsset } from "@/lib/pdf-import";
import { parsePdfNote } from "@/lib/pdf-note";
import { globalDispatch } from "@/store/global.store";
import { Note, NoteType } from "@/store/note";
import { repositories } from "@/store/repositories";
import { uiDispatch } from "@/store/ui.store";

export const MARKDOWN_FILE_TYPES = ".md,.markdown,text/markdown,text/plain";

const reportError = (error: unknown): void => {
    uiDispatch.setError(error instanceof Error ? error.message : "Could not transfer the note.");
};

/** Creates a note from a Markdown file and opens it. */
export async function importMarkdownFile(file: File, navigate: NavigateFunction): Promise<void> {
    try {
        const content = await file.text();
        const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
        const metadata: unknown = frontmatter ? YAML.parse(frontmatter) : null;
        const type = metadata && typeof metadata === "object" && "type" in metadata ? metadata.type : undefined;
        const noteType = Object.values(NoteType).find((value) => value === type) ?? NoteType.note;
        const note = Note.new(file.name.replace(/\.(md|markdown)$/i, ""), content, noteType);
        await repositories.notes.save(note);
        await globalDispatch.note(note);
        navigate(`/note/${note.id}`);
    } catch (error) {
        reportError(error);
    }
}

/** Asks for a Markdown file. The field is on the page while it is open, because Safari ignores one that is not. */
export function importMarkdownNote(navigate: NavigateFunction): void {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = MARKDOWN_FILE_TYPES;
    input.hidden = true;
    input.addEventListener("change", () => {
        const file = input.files?.[0];
        input.remove();
        if (file) {void importMarkdownFile(file, navigate);}
    });
    input.addEventListener("cancel", () => input.remove());
    document.body.append(input);
    input.click();
}

/** Saves or shares a note as a file: the original of a PDF note, the Markdown of any other. */
export async function exportNote(note: Note): Promise<void> {
    try {
        if (note.noteType === NoteType.pdf) {
            const notebook = parsePdfNote(note.content);
            const data = await readPdfAsset(note, notebook);
            await exportFile(notebook.pdf.filename, new Blob([new Uint8Array(data)], { type: "application/pdf" }));
            return;
        }
        const content = editorSearchGlobalRef.current?.getContent() ?? note.content;
        await exportFile(`${note.title}.md`, new Blob([content], { type: "text/markdown;charset=utf-8" }));
    } catch (error) {
        reportError(error);
    }
}
