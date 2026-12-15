import { afterEach, describe, expect, it } from "vitest";
import { startKeyAction, startKeysAreFree } from "./start-keys";

const press = (key: string, extra: Partial<Parameters<typeof startKeyAction>[0]> = {}) =>
    startKeyAction(
        { key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, defaultPrevented: false, isComposing: false, ...extra },
        3,
    );

describe("startKeyAction", () => {
    it("maps the five letters to their actions, in either case", () => {
        expect(press("n")).toEqual({ kind: "new-note" });
        expect(press("f")).toEqual({ kind: "find" });
        expect(press("g")).toEqual({ kind: "search-text" });
        expect(press("t")).toEqual({ kind: "today" });
        expect(press("s")).toEqual({ kind: "settings" });
        // Caps Lock gives the capital, and the key still means the same.
        expect(press("N")).toEqual({ kind: "new-note" });
        expect(press("n", { shiftKey: true })).toBeNull();
    });

    it("opens the recent note of a digit, only when there is one", () => {
        expect(press("1")).toEqual({ kind: "open-recent", index: 0 });
        expect(press("3")).toEqual({ kind: "open-recent", index: 2 });
        expect(press("4")).toBeNull();
        expect(press("0")).toBeNull();
        expect(startKeyAction({ key: "1", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, defaultPrevented: false, isComposing: false }, 0)).toBeNull();
    });

    it("leaves alone keys with a modifier, held keys, handled keys and other keys", () => {
        expect(press("n", { ctrlKey: true })).toBeNull();
        expect(press("n", { metaKey: true })).toBeNull();
        expect(press("n", { altKey: true })).toBeNull();
        expect(press("n", { repeat: true })).toBeNull();
        expect(press("n", { defaultPrevented: true })).toBeNull();
        expect(press("n", { isComposing: true })).toBeNull();
        expect(press("x")).toBeNull();
        expect(press("Enter")).toBeNull();
        expect(press("ArrowDown")).toBeNull();
    });
});

describe("startKeysAreFree", () => {
    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("is free when nothing has focus and nothing is open", () => {
        expect(startKeysAreFree()).toBe(true);
    });

    it("is not free while something has focus", () => {
        const field = document.createElement("input");
        document.body.append(field);
        field.focus();

        expect(startKeysAreFree()).toBe(false);
    });

    it("is not free while a dialog or a menu is open", () => {
        const dialog = document.createElement("div");
        dialog.setAttribute("role", "dialog");
        document.body.append(dialog);
        expect(startKeysAreFree()).toBe(false);
        dialog.remove();

        const menu = document.createElement("div");
        menu.setAttribute("role", "menu");
        document.body.append(menu);
        expect(startKeysAreFree()).toBe(false);
    });
});
