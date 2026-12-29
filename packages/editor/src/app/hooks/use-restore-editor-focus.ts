import { useEffect } from "react";
import { focusActiveEditor } from "@/lib/focus-editor";

const OVERLAY = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';
/** What can still be open when another overlay closes. A list box or a menu can stay in the page, hidden, for good. */
const MODAL = '[role="dialog"]:not([aria-hidden="true"]), [role="alertdialog"]:not([aria-hidden="true"])';
/** The buttons of the app around the editor. Closing what they opened leaves focus on them, which is no place to type. */
const CHROME = ".writeme-status-line, .writeme-app-header, .writeme-tabs-bar";

const hasOverlay = (node: Node): boolean =>
    node instanceof HTMLElement && (node.matches(OVERLAY) || node.querySelector(OVERLAY) !== null);

/**
 * The focus rule of the app, in one place: when a picker, a dialog or a menu closes, focus goes back to the active
 * editor with its caret, so typing goes into the note. A closing dialog gives focus to whatever opened it. When that is
 * a button of the app around the editor, or nothing, the editor takes it. A control of the page itself, such as a
 * button in the toolbar of a note or in a settings page, keeps it, and so does a field. Nothing happens while another
 * dialog is still open.
 */
export function useRestoreEditorFocus(): void {
    useEffect(() => {
        let frame = 0;
        const observer = new MutationObserver((records) => {
            const closed = records.some((record) => [...record.removedNodes].some(hasOverlay));
            if (!closed) {return;}
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                if (document.querySelector(MODAL)) {return;}
                const active = document.activeElement;
                const nowhere = !(active instanceof HTMLElement) || active === document.body;
                if (nowhere || active.closest(CHROME)) {focusActiveEditor();}
            });
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => {
            observer.disconnect();
            cancelAnimationFrame(frame);
        };
    }, []);
}
