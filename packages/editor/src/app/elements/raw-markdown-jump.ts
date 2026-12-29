import { EditorSelection } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { NoteJumpTarget } from "@/lib/note-jump";

/**
 * Selects the match of a search in the Markdown text and scrolls to it. If the line moved since the search, the match
 * is looked for on the line, and the line is selected when the text is gone. Returns false while there is no text yet.
 */
export function jumpToMatch(view: EditorView, target: NoteJumpTarget): boolean {
    const { doc } = view.state;
    if (doc.length === 0) {return false;}
    const line = doc.line(Math.min(Math.max(1, target.line), doc.lines));
    const matchText = target.lineText.slice(target.start, target.end);
    const column = target.lineOffset + target.start;
    const compare = (value: string): string => (target.caseSensitive ? value : value.toLowerCase());

    let from = line.from + column;
    let to = from + matchText.length;
    const here = compare(doc.sliceString(from, to));
    if (!matchText || here !== compare(matchText)) {
        const at = matchText ? compare(line.text).indexOf(compare(matchText)) : -1;
        if (at === -1) {
            from = line.from;
            to = line.to;
        } else {
            from = line.from + at;
            to = from + matchText.length;
        }
    }
    view.dispatch({ selection: EditorSelection.range(from, to), scrollIntoView: true });
    view.focus();
    return true;
}
