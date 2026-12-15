import { scrollToElement } from "./editor-scroll";
import { normalizeHeading } from "./note-sections";

const ATTEMPTS = 90;
/** Frames to keep the target in place: a note that just opened focuses its first line and scrolls back up. */
const SETTLE_FRAMES = 20;

function findTarget(editor: Element, subpath: string): HTMLElement | undefined {
    const block = /^#?\^(.+)$/u.exec(subpath)?.[1];
    if (block) {
        const marker = `^${block}`;
        const blocks = Array.from(editor.querySelectorAll<HTMLElement>("p, li, h1, h2, h3, h4, h5, h6"));
        return blocks.filter((element) => !element.closest("[data-note-preview]") && element.textContent?.trimEnd().endsWith(marker)).at(-1);
    }
    const wanted = normalizeHeading(subpath.split("#").findLast((name) => name.trim() !== "") ?? "");
    return Array.from(editor.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")).find(
        (heading) => !heading.closest("[data-note-preview]") && normalizeHeading(heading.textContent ?? "") === wanted,
    );
}

/** Scrolls an opened note to the heading or block of a link. The note may still be loading, so it looks for a while. */
export function scrollToSubpath(noteId: string, subpath: string | null | undefined): void {
    if (!subpath) {return;}
    let attempts = 0;
    let settled = 0;
    const look = () => {
        const editor = document.querySelector(`#editor-container-${CSS.escape(noteId)} .ProseMirror`);
        const target = editor ? findTarget(editor, subpath) : undefined;
        if (target) {
            scrollToElement(target, "auto");
            settled += 1;
        }
        attempts += 1;
        if (attempts < ATTEMPTS && settled < SETTLE_FRAMES) {requestAnimationFrame(look);}
    };
    requestAnimationFrame(look);
}
