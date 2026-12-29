import { beforeEach, describe, expect, it } from "vitest";
import { focusPaneInDirection } from "./focus-pane";

function addPane(id: string, rect: { left: number; top: number; right: number; bottom: number }): HTMLElement {
    const section = document.createElement("section");
    section.dataset.editorPaneId = id;
    section.getBoundingClientRect = () => ({ ...rect, x: rect.left, y: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top, toJSON: () => ({}) });
    const editor = document.createElement("div");
    editor.className = "ProseMirror";
    editor.tabIndex = 0;
    editor.id = `editor-${id}`;
    section.append(editor);
    document.body.append(section);
    return section;
}

describe("focusPaneInDirection", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
        // Two on top, one below, whatever the order they were added in.
        addPane("below", { left: 0, top: 300, right: 1000, bottom: 600 });
        addPane("left", { left: 0, top: 0, right: 500, bottom: 300 });
        addPane("right", { left: 500, top: 0, right: 1000, bottom: 300 });
    });

    it("focuses the editor of the split that lies in that direction", () => {
        expect(focusPaneInDirection("left", "right")).toBe(true);
        expect(document.activeElement?.id).toBe("editor-right");
        expect(focusPaneInDirection("right", "down")).toBe(true);
        expect(document.activeElement?.id).toBe("editor-below");
        expect(focusPaneInDirection("below", "up")).toBe(true);
        expect(["editor-left", "editor-right"]).toContain(document.activeElement?.id);
    });

    it("leaves focus where it is when no split lies that way", () => {
        (document.getElementById("editor-left") as HTMLElement).focus();

        expect(focusPaneInDirection("left", "left")).toBe(false);
        expect(focusPaneInDirection("left", "up")).toBe(false);
        expect(document.activeElement?.id).toBe("editor-left");
    });

    it("does nothing for a split that is not shown", () => {
        expect(focusPaneInDirection("missing", "right")).toBe(false);
    });
});
