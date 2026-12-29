import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ focusEditor: vi.fn() }));
vi.mock("@/lib/focus-editor", () => ({ focusActiveEditor: mocks.focusEditor }));

const { useRestoreEditorFocus } = await import("./use-restore-editor-focus");

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const settle = async () => {
    await act(async () => {
        await Promise.resolve();
        await frame();
        await frame();
    });
};
const open = (role: string): HTMLElement => {
    const overlay = document.createElement("div");
    overlay.setAttribute("role", role);
    document.body.append(overlay);
    return overlay;
};

describe("useRestoreEditorFocus", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        document.body.innerHTML = "";
    });
    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("puts focus back in the editor when a dialog closes", async () => {
        renderHook(() => useRestoreEditorFocus());
        const dialog = open("dialog");
        await settle();
        expect(mocks.focusEditor).not.toHaveBeenCalled();

        dialog.remove();
        await settle();

        expect(mocks.focusEditor).toHaveBeenCalledOnce();
    });

    it("does the same for a menu, a list box and a dialog inside another element", async () => {
        renderHook(() => useRestoreEditorFocus());

        for (const role of ["menu", "listbox", "alertdialog"]) {
            const wrapper = document.createElement("section");
            const inner = document.createElement("div");
            inner.setAttribute("role", role);
            wrapper.append(inner);
            document.body.append(wrapper);
            await settle();
            wrapper.remove();
            await settle();
        }

        expect(mocks.focusEditor).toHaveBeenCalledTimes(3);
    });

    it("takes focus from the app's own button that opened the dialog, which is no place to type", async () => {
        renderHook(() => useRestoreEditorFocus());
        const bar = document.createElement("footer");
        bar.className = "writeme-status-line";
        const trigger = document.createElement("button");
        bar.append(trigger);
        document.body.append(bar);
        const dialog = open("dialog");
        await settle();

        dialog.remove();
        trigger.focus();
        await settle();

        expect(mocks.focusEditor).toHaveBeenCalledOnce();
    });

    it("leaves focus on a control of the page that opened the dialog, and in a field", async () => {
        renderHook(() => useRestoreEditorFocus());
        const control = document.createElement("button");
        const field = document.createElement("input");
        document.body.append(control, field);

        for (const target of [control, field]) {
            const dialog = open("dialog");
            await settle();
            dialog.remove();
            target.focus();
            await settle();
        }

        expect(mocks.focusEditor).not.toHaveBeenCalled();
    });

    it("waits while another overlay is still open", async () => {
        renderHook(() => useRestoreEditorFocus());
        const first = open("dialog");
        open("dialog");
        await settle();

        first.remove();
        await settle();

        expect(mocks.focusEditor).not.toHaveBeenCalled();
    });

    it("does not wait for a menu or a list box that stays in the page", async () => {
        renderHook(() => useRestoreEditorFocus());
        const staying = open("listbox");
        const dialog = open("dialog");
        await settle();

        dialog.remove();
        await settle();

        expect(staying).toBeInTheDocument();
        expect(mocks.focusEditor).toHaveBeenCalledOnce();
    });

    it("ignores elements that are not overlays, and stops when the component unmounts", async () => {
        const { unmount } = renderHook(() => useRestoreEditorFocus());
        const plain = document.createElement("div");
        document.body.append(plain);
        await settle();
        plain.remove();
        await settle();
        expect(mocks.focusEditor).not.toHaveBeenCalled();

        unmount();
        const dialog = open("dialog");
        await settle();
        dialog.remove();
        await settle();
        expect(mocks.focusEditor).not.toHaveBeenCalled();
    });
});
