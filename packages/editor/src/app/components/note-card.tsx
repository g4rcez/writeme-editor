import { Editor } from "@tiptap/core";
import { useMemo } from "react";
import { createExtensions } from "@/app/extensions";
import { useNoteContents } from "@/lib/note-contents";
import { renderNotePreview } from "@/lib/note-preview";
import { useGlobalStore } from "@/store/global.store";

let renderer: Editor | null = null;

/** An editor without a view, for its schema and markdown parser. */
const previewEditor = (): Editor => {
    renderer ??= new Editor({ element: null, extensions: createExtensions(() => "github-dark") });
    return renderer;
};

export function NoteCard({ noteId, onOpen }: { noteId: string; onOpen: (noteId: string) => void }) {
    const [state] = useGlobalStore((current) => ({ notes: current.notes }));
    const note = state.notes.find((item) => item.id === noteId);
    const preview = useMemo(
        () => (note ? renderNotePreview(previewEditor(), state.notes, note, null) : null),
        [note, state.notes],
    );
    useNoteContents(preview?.stubs.length ? preview.stubs : false);
    const open = () => onOpen(noteId);

    if (!note) {
        return <div className="flex justify-center items-center p-4 h-full text-sm text-muted-foreground">Note deleted</div>;
    }
    return (
        <article aria-label={`Note card ${note.title}`} data-note-preview="" className="flex flex-col w-full h-full text-left bg-card-background text-foreground">
            <header className="flex gap-2 justify-between items-center px-3 py-2 border-b border-card-border">
                <h3 className="text-sm font-semibold truncate">{note.title}</h3>
                <button type="button" onClick={open} className="text-xs text-primary hover:underline">
                    Open
                </button>
            </header>
            <div
                className="overflow-auto flex-1 px-3 py-2 text-sm writeme-editor-content writeme-note-preview"
                dangerouslySetInnerHTML={{ __html: preview?.html ?? "" }}
            />
        </article>
    );
}
