import { describe, it, expect } from "vitest";
import { mapShortcutOS } from "./shortcut-items";

describe("shortcut-items", () => {
    it("formats Electron CommandOrControl accelerators for display", () => {
        const label = mapShortcutOS("CommandOrControl+Alt+N");

        expect(label).toMatch(/^(⌘|Ctrl) \+ Alt \+ N$/);
        expect(label).not.toContain("CommandOrControl");
    });
});
