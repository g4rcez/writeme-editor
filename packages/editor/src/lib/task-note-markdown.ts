import { parse } from "yaml";
import { NoteType } from "@/store/note";

function frontmatterType(content: string): unknown {
    const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
    if (!frontmatter) {return undefined;}
    try {
        const metadata: unknown = parse(frontmatter);
        return !!metadata && typeof metadata === "object" && "type" in metadata ? metadata.type : undefined;
    } catch {
        return undefined;
    }
}

export const isTaskNoteMarkdown = (content: string): boolean => frontmatterType(content) === "task";

/** The type of a note that a workspace file describes in its frontmatter. */
export function workspaceNoteType(content: string): NoteType {
    const type = frontmatterType(content);
    if (type === "task") {return NoteType.task;}
    return type === "excalidraw" ? NoteType.excalidraw : NoteType.note;
}
