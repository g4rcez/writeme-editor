import { describe, it, expect } from "vitest";
import { afterEach, vi } from "vitest";
import { compactShortcut, mapShortcutOS } from "./shortcut-items";

describe("shortcut-items", () => {
    it("formats Electron CommandOrControl accelerators for display", () => {
        const label = mapShortcutOS("CommandOrControl+Alt+N");

        expect(label).toMatch(/^(⌘|Ctrl) \+ Alt \+ N$/);
        expect(label).not.toContain("CommandOrControl");
    });

    describe("compactShortcut", () => {
        afterEach(() => vi.unstubAllGlobals());

        it("uses symbols without separators on a Mac", () => {
            vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" });

            expect(compactShortcut("Mod+Shift+F")).toBe("⌘⇧F");
            expect(compactShortcut("Mod+;")).toBe("⌘;");
            expect(compactShortcut("Mod+K")).toBe("⌘K");
        });

        it("keeps words joined with plus elsewhere", () => {
            vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });

            expect(compactShortcut("Mod+Shift+P")).toBe("Ctrl+Shift+P");
            expect(compactShortcut("Mod+B")).toBe("Ctrl+B");
        });
    });
});
