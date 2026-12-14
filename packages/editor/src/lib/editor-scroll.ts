import type { EditorView } from "@tiptap/pm/view";

/** Scrolls the editor's container, not the document body, so `pos` sits one third from the top. */
export function scrollToPos(view: EditorView, pos: number): void {
    const container = document.getElementById("main-scroll-container");
    if (!container) {
        return;
    }
    try {
        const coords = view.coordsAtPos(pos);
        const containerRect = container.getBoundingClientRect();
        const targetScrollTop = container.scrollTop + coords.top - containerRect.top - containerRect.height / 3;
        container.scrollTop = Math.max(0, targetScrollTop);
    } catch {
        return;
    }
}
