import { describe, expect, it } from "vitest";
import { hotkeyFromEvent } from "./key-recorder";

const event = (key: string, init: Partial<KeyboardEvent> = {}) => ({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...init,
});

describe("hotkeyFromEvent", () => {
    it("writes Ctrl and Cmd as Mod, so the key works on every platform", () => {
        expect(hotkeyFromEvent(event("k", { ctrlKey: true }))).toBe("Mod+K");
        expect(hotkeyFromEvent(event("k", { metaKey: true }))).toBe("Mod+K");
        expect(hotkeyFromEvent(event("p", { metaKey: true, shiftKey: true }))).toBe("Mod+Shift+P");
        expect(hotkeyFromEvent(event("Tab", { ctrlKey: true }))).toBe("Mod+Tab");
        expect(hotkeyFromEvent(event(" ", { ctrlKey: true }))).toBe("Mod+Space");
        expect(hotkeyFromEvent(event("j", { altKey: true }))).toBe("Alt+J");
    });

    it("needs Mod or Alt, unless the key is a function key", () => {
        expect(hotkeyFromEvent(event("k"))).toBeNull();
        expect(hotkeyFromEvent(event("k", { shiftKey: true }))).toBeNull();
        expect(hotkeyFromEvent(event("F5"))).toBe("F5");
    });

    it("waits for a key after a modifier", () => {
        expect(hotkeyFromEvent(event("Control", { ctrlKey: true }))).toBeNull();
        expect(hotkeyFromEvent(event("Shift", { shiftKey: true }))).toBeNull();
    });
});
