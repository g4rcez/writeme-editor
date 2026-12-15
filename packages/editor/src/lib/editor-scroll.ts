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

/** Scrolls the editor's container so that `element` starts near the top. */
export function scrollToElement(element: HTMLElement, behavior: ScrollBehavior): void {
    const container = document.getElementById("main-scroll-container");
    if (!container) {
        element.scrollIntoView({ behavior, block: "start" });
        return;
    }
    const top = container.scrollTop + element.getBoundingClientRect().top - container.getBoundingClientRect().top - 48;
    container.scrollTo({ top: Math.max(0, top), behavior });
}

/** False for a heading of another note shown inside this one. */
export const isOwnHeading = (heading: Element): boolean => !heading.closest("[data-note-preview]");
