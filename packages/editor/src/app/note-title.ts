import { replaceFirstMarkdownH1 } from "@/lib/markdown-title";
import type { GlobalDispatchers } from "@/store/global.store";
import { isNoteStub, type Note } from "@/store/note";
import { repositories } from "@/store/repositories";
import { isLatexFilePath } from "@/types/workspace-files";

type NoteTitleDispatchers = Pick<GlobalDispatchers, "updateNoteContent" | "updateNoteTitle">;

export async function saveNoteTitle(
    listed: Note,
    title: string,
    dispatch: NoteTitleDispatchers,
): Promise<void> {
    // a note from a list has no content to find the heading in
    const note = isNoteStub(listed) ? ((await repositories.notes.getOne(listed.id)) ?? listed) : listed;
    if (!isLatexFilePath(note.filePath)) {
        const updatedContent = replaceFirstMarkdownH1(note.content || "", title);
        if (updatedContent !== null && updatedContent !== note.content) {
            await dispatch.updateNoteContent(note.id, updatedContent);
        }
    }

    await dispatch.updateNoteTitle(note.id, title);
}
