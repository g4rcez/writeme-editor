import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refs = vi.hoisted(() => ({
    search: { current: null as { focus: () => void } | null },
    tiptap: { current: null as { isDestroyed: boolean; commands: { focus: (...args: Array<unknown>) => void } } | null },
}));

vi.mock("@/app/editor-global-ref", () => ({ editorSearchGlobalRef: refs.search, editorGlobalRef: refs.tiptap }));

const { focusActiveEditor } = await import("./focus-editor");
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

describe("focusActiveEditor", () => {
    beforeEach(() => {
        refs.search.current = null;
        refs.tiptap.current = null;
        document.body.innerHTML = "";
    });
    afterEach(() => vi.restoreAllMocks());

    it("focuses the editor that find and replace knows, with its caret where it was", async () => {
        const focus = vi.fn();
        refs.search.current = { focus };

        focusActiveEditor();
        await frame();

        expect(focus).toHaveBeenCalledOnce();
    });

    it("falls back to the Tiptap editor, without scrolling", async () => {
        const focus = vi.fn();
        refs.tiptap.current = { isDestroyed: false, commands: { focus } };

        focusActiveEditor();
        await frame();

        expect(focus).toHaveBeenCalledWith(null, { scrollIntoView: false });
    });

    it("skips a destroyed editor and focuses the Markdown editor in the page", async () => {
        const focus = vi.fn();
        refs.tiptap.current = { isDestroyed: true, commands: { focus } };
        document.body.innerHTML = '<div class="cm-content" tabindex="0"></div>';

        focusActiveEditor();
        await frame();

        expect(focus).not.toHaveBeenCalled();
        expect(document.querySelector(".cm-content")).toHaveFocus();
    });

    it("does nothing where no editor shows", async () => {
        expect(() => {
            focusActiveEditor();
        }).not.toThrow();
        await frame();
    });
});
