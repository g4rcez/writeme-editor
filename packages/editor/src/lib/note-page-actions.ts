/**
 * Things that the buttons of the note toolbar did and that now have commands. The page that shows the note owns that
 * state, so a command asks it with an event.
 */
export type NotePageAction =
    | "toggle-editor-mode"
    | "editor-mode-markdown"
    | "editor-mode-formatted"
    | "open-history"
    | "toggle-pane-mode"
    | "split-right"
    | "split-down"
    | "split-close"
    | "split-focus-left"
    | "split-focus-right"
    | "split-focus-up"
    | "split-focus-down"
    | "split-grow"
    | "split-shrink"
    | "split-equal";

const EVENT = "writeme:note-page-action";

export function requestNotePageAction(action: NotePageAction): void {
    window.dispatchEvent(new CustomEvent<NotePageAction>(EVENT, { detail: action }));
}

/** Calls `handler` for every action that is asked for. Returns the way to stop. */
export function onNotePageAction(handler: (action: NotePageAction) => void): () => void {
    const listener = (event: Event): void => {
        if (event instanceof CustomEvent) {handler(event.detail as NotePageAction);}
    };
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
}
