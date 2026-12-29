import { editorGlobalRef, editorSearchGlobalRef } from "@/app/editor-global-ref";

/**
 * Puts focus back in the active editor, with its caret where it was. Overlays, dialogs, menus and the explorer call this
 * when they close, so typing always goes into the note. It does nothing when no editor shows, such as on a page.
 */
export function focusActiveEditor(): void {
    // After the overlay is gone: a closing dialog restores focus to its trigger after this tick.
    requestAnimationFrame(() => {
        const search = editorSearchGlobalRef.current;
        if (search) {
            search.focus();
            return;
        }
        const tiptap = editorGlobalRef.current;
        if (tiptap && !tiptap.isDestroyed) {
            tiptap.commands.focus(null, { scrollIntoView: false });
            return;
        }
        document.querySelector<HTMLElement>('[aria-label="Note editor"], .cm-content')?.focus({ preventScroll: true });
    });
}
