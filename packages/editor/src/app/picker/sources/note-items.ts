import { formatSimplifiedPath, getRelativePath } from "@/lib/file-utils";
import { type Note, NoteType } from "@/store/note";
import { openNote, openNoteBeside } from "../open-note";
import type { PickerEnv, PickerItem } from "../types";

const TYPE_TAGS: Partial<Record<NoteType, string>> = {
    [NoteType.quick]: "Quick",
    [NoteType.math]: "Math",
    [NoteType["read-it-later"]]: "Read later",
    [NoteType.json]: "JSON",
    [NoteType.freehand]: "Handwritten",
    [NoteType.task]: "Tasks",
    [NoteType.pdf]: "PDF",
    [NoteType.excalidraw]: "Drawing",
    [NoteType["meeting-note"]]: "Meeting",
};

/** The folder of a note, relative to the workspace. */
export function noteFolder(note: Note, directory: string | null): string | undefined {
    if (!note.filePath) {return undefined;}
    const relative = directory ? getRelativePath(directory, note.filePath) : note.filePath;
    const folder = relative.includes("/") ? relative.slice(0, relative.lastIndexOf("/")) : "";
    return formatSimplifiedPath(folder) || undefined;
}

export function noteItem(note: Note, env: Pick<PickerEnv, "directory" | "commandContext">): PickerItem {
    const { navigate } = env.commandContext;
    return {
        note,
        id: note.id,
        title: note.title || "Untitled",
        subtitle: noteFolder(note, env.directory),
        tag: note.favorite ? "★" : TYPE_TAGS[note.noteType],
        run: ({ split }) => (split ? openNoteBeside(note.id, navigate) : openNote(note.id, navigate)),
    };
}

/** The notes a picker lists: no templates, and none in the Trash. */
export const isListedNote = (note: Note): boolean => !note.deletedAt && note.noteType !== NoteType.template;
