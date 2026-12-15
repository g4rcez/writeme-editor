import { type PaneDirection, paneInDirection } from "./pane-focus";

const EDITOR_SELECTOR = '.ProseMirror, .cm-content, [contenteditable="true"]';

/**
 * Moves focus to the editor of the split that lies in a direction from the active one, by where the splits are on the
 * screen. Returns false when no split lies that way. Focusing the editor is what makes its split the active one.
 */
export function focusPaneInDirection(activePaneId: string, direction: PaneDirection, root: ParentNode = document): boolean {
    const sections = [...root.querySelectorAll<HTMLElement>("[data-editor-pane-id]")];
    const rects = sections.flatMap((section) => {
        const id = section.dataset.editorPaneId;
        if (!id) {return [];}
        const { left, top, right, bottom } = section.getBoundingClientRect();
        return [{ id, left, top, right, bottom }];
    });
    const target = paneInDirection(rects, activePaneId, direction);
    if (!target) {return false;}
    const editor = sections.find((section) => section.dataset.editorPaneId === target)?.querySelector<HTMLElement>(EDITOR_SELECTOR);
    if (!editor) {return false;}
    editor.focus({ preventScroll: true });
    return true;
}
