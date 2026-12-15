import { markdown } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import { type JSX, useDeferredValue, useEffect, useRef, useState } from "react";
import { appDarkCodeMirrorTheme, appLightCodeMirrorTheme } from "@/app/elements/code-block/editor-themes";
import { globalState } from "@/store/global.store";
import { isNoteStub, type Note } from "@/store/note";
import { repositories } from "@/store/repositories";

/** A preview shows the start of a note. */
const PREVIEW_LIMIT = 20_000;
/** A search result can be anywhere in the note, so more of it is loaded. */
const PREVIEW_LINE_LIMIT = 400_000;
/** Moving fast through the list must not read a file for every row it passes. */
const PREVIEW_DELAY_MS = 120;

/** The text of a note. A note of a list can be a stub without content, so it is loaded. */
async function noteText(note: Note): Promise<string> {
    if (!isNoteStub(note)) {return note.content;}
    return (await repositories.notes.getOne(note.id))?.content ?? "";
}

/** A read-only view of the Markdown of a note. It does not use the note editor, so it opens fast and changes nothing. */
export default function PickerPreview({ note, line }: { note: Note; line?: number }): JSX.Element {
    const settled = useDeferredValue(note);
    const [text, setText] = useState<{ id: string; text: string } | null>(null);
    const host = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let current = true;
        const timer = setTimeout(() => {
            noteText(settled)
                .then((content) => current && setText({ id: settled.id, text: content }))
                .catch(() => current && setText({ id: settled.id, text: "" }));
        }, PREVIEW_DELAY_MS);
        return () => {
            current = false;
            clearTimeout(timer);
        };
    }, [settled.id]);

    // The text of the note before this one stays until the new one loads, but is not shown.
    const shown = text?.id === settled.id ? text : null;

    useEffect(() => {
        if (!shown || !host.current) {return;}
        const dark = globalState().theme !== "light";
        const view = new EditorView({
            parent: host.current,
            state: EditorState.create({
                doc: shown.text.slice(0, line ? PREVIEW_LINE_LIMIT : PREVIEW_LIMIT),
                extensions: [
                    EditorView.decorations.of((editorView) => {
                        const { doc } = editorView.state;
                        if (!line || line > doc.lines) {return Decoration.none;}
                        return Decoration.set([Decoration.line({ class: "cm-picker-hit" }).range(doc.line(line).from)]);
                    }),
                    EditorView.baseTheme({
                        ".cm-picker-hit": { backgroundColor: "color-mix(in srgb, var(--var-color-primary) 22%, transparent)" },
                    }),
                    markdown(),
                    EditorView.lineWrapping,
                    EditorState.readOnly.of(true),
                    EditorView.editable.of(false),
                    dark ? appDarkCodeMirrorTheme() : appLightCodeMirrorTheme(),
                ],
            }),
        });
        if (line && line <= view.state.doc.lines) {
            // Show the lines around the match: the preview opens on them, not at the top of the note.
            view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(line).from, { y: "center" }) });
        }
        return () => view.destroy();
    }, [shown, line]);

    return (
        <div className="flex h-full min-h-0 flex-col" aria-label={`Preview of ${note.title || "Untitled"}`} role="region">
            <p className="truncate border-b border-floating-border px-3 py-2 text-xs font-medium text-muted-foreground">
                {note.title || "Untitled"}
            </p>
            <div ref={host} className="min-h-0 flex-1 overflow-auto px-1 text-sm" data-picker-preview />
        </div>
    );
}
