import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    chord: "Mod+;",
    overrides: {} as Record<string, unknown>,
    dispatch: { commander: vi.fn(), setCreateNoteDialog: vi.fn() },
    note: null as unknown,
}));

vi.mock("@/store/global.store", () => ({
    CommanderType: { All: "all", Notes: "Notes", OpenTabs: "OpenTabs" },
    globalDispatch: mocks.dispatch,
    globalState: () => ({ theme: "dark", note: mocks.note, notes: [], directory: null }),
    useGlobalStore: () => [{ tabs: [], activeTabId: null, terminalSessions: [] }, mocks.dispatch],
}));
vi.mock("@/store/ui.store", () => ({ uiDispatch: { toggleSidebar: vi.fn(), toggleFocusMode: vi.fn() } }));
vi.mock("@/lib/is-electron", () => ({ isElectron: vi.fn(() => false) }));
vi.mock("./use-key-settings", () => ({
    useKeyOverrides: () => mocks.overrides,
    useSequenceChord: () => mocks.chord,
}));

const { useSequenceKeys, SEQUENCE_TIMEOUT_MS } = await import("./use-sequence-keys");
const { useSequenceStore } = await import("./sequence-store");

const press = (init: KeyboardEventInit & { key: string }, target: EventTarget = window): KeyboardEvent => {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
};
const chordKey = (extra: KeyboardEventInit = {}) => press({ key: ";", ctrlKey: true, code: "Semicolon", ...extra });
const typed = () => useSequenceStore.getState();

describe("useSequenceKeys", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.chord = "Mod+;";
        mocks.overrides = {};
        mocks.note = null;
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    const render = () =>
        renderHook(
            () => {
                useSequenceKeys();
                return useLocation();
            },
            { wrapper: MemoryRouter },
        );

    it("runs the command of a sequence", () => {
        const { result } = render();

        act(() => void chordKey());
        expect(typed()).toEqual({ active: true, keys: [], hinting: false });
        act(() => void press({ key: "f" }));
        expect(typed().keys).toEqual(["f"]);
        act(() => void press({ key: "b" }));

        expect(mocks.dispatch.commander).toHaveBeenCalledWith(true, "OpenTabs");
        expect(typed()).toEqual({ active: false, keys: [], hinting: false });
        expect(result.current.pathname).toBe("/");
    });

    it("runs a command that navigates", () => {
        const { result } = render();

        act(() => void chordKey());
        act(() => void press({ key: "g" }));
        act(() => void press({ key: "s" }));

        expect(result.current.pathname).toBe("/settings");
    });

    it("keeps every key of a sequence away from the page", () => {
        const field = document.createElement("textarea");
        const reached = vi.fn();
        field.addEventListener("keydown", reached);
        document.body.append(field);
        render();

        const events = [chordKey(), press({ key: "f" }, field), press({ key: "z" }, field)];

        expect(events.every((event) => event.defaultPrevented)).toBe(true);
        expect(reached).not.toHaveBeenCalled();
        field.remove();
    });

    it("leaves keys alone when no sequence is active", () => {
        render();

        const plain = press({ key: "f" });
        const modified = press({ key: ";" });

        expect(plain.defaultPrevented).toBe(false);
        expect(modified.defaultPrevented).toBe(false);
        expect(typed().active).toBe(false);
    });

    it("cancels with Escape, and stops a mismatch", () => {
        render();

        act(() => void chordKey());
        const escape = press({ key: "Escape" });
        expect(escape.defaultPrevented).toBe(true);
        expect(typed().active).toBe(false);

        act(() => void chordKey());
        act(() => void press({ key: "z" }));
        expect(typed().active).toBe(false);
        expect(mocks.dispatch.commander).not.toHaveBeenCalled();
    });

    it("goes back a key with Backspace", () => {
        render();

        act(() => void chordKey());
        act(() => void press({ key: "f" }));
        act(() => void press({ key: "Backspace" }));
        expect(typed()).toEqual({ active: true, keys: [], hinting: false });
        act(() => void press({ key: "Backspace" }));
        expect(typed().active).toBe(false);
    });

    it("cancels with the chord, and runs a modified shortcut instead of eating it", () => {
        render();

        act(() => void chordKey());
        act(() => void chordKey());
        expect(typed().active).toBe(false);

        act(() => void chordKey());
        const shortcut = press({ key: "t", ctrlKey: true });
        expect(shortcut.defaultPrevented).toBe(false);
        expect(typed().active).toBe(false);
    });

    it("waits through a modifier key", () => {
        render();

        act(() => void chordKey());
        act(() => void press({ key: "Shift", shiftKey: true }));
        expect(typed().active).toBe(true);
    });

    it("gives up when nobody finishes the sequence", () => {
        vi.useFakeTimers();
        render();

        act(() => void chordKey());
        act(() => void vi.advanceTimersByTime(SEQUENCE_TIMEOUT_MS + 1));

        expect(typed().active).toBe(false);
    });

    it("waits for as long as it takes while the key hints show", () => {
        vi.useFakeTimers();
        render();

        act(() => void chordKey());
        act(() => useSequenceStore.dispatchers.setHinting(true));
        act(() => void vi.advanceTimersByTime(SEQUENCE_TIMEOUT_MS * 3));
        expect(typed().active).toBe(true);

        act(() => useSequenceStore.dispatchers.setHinting(false));
        act(() => void vi.advanceTimersByTime(SEQUENCE_TIMEOUT_MS + 1));
        expect(typed().active).toBe(false);
    });

    it("lets a click on the key hints through, and ends the sequence for any other click", () => {
        const hints = document.createElement("div");
        hints.setAttribute("data-key-hints", "");
        const inside = document.createElement("button");
        hints.append(inside);
        document.body.append(hints);
        render();

        act(() => void chordKey());
        act(() => void inside.dispatchEvent(new Event("pointerdown", { bubbles: true })));
        expect(typed().active).toBe(true);

        act(() => void document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })));
        expect(typed().active).toBe(false);
        hints.remove();
    });

    it("ignores keys of an input method editor", () => {
        render();

        const composing = press({ key: ";", ctrlKey: true, isComposing: true });

        expect(composing.defaultPrevented).toBe(false);
        expect(typed().active).toBe(false);
    });

    it("starts from the physical key when the layout types something else for it", () => {
        render();

        act(() => void press({ key: "ç", ctrlKey: true, code: "Semicolon" }));

        expect(typed().active).toBe(true);
    });

    it("uses the sequence a user chose, and no longer the default", () => {
        mocks.overrides = { "tabs.open": { sequence: "x y" }, "notes.find": { sequence: null } };
        render();

        act(() => void chordKey());
        act(() => void press({ key: "x" }));
        act(() => void press({ key: "y" }));
        expect(mocks.dispatch.commander).toHaveBeenCalledWith(true, "OpenTabs");

        mocks.dispatch.commander.mockClear();
        act(() => void chordKey());
        act(() => void press({ key: "f" }));
        act(() => void press({ key: "f" }));
        expect(mocks.dispatch.commander).not.toHaveBeenCalled();
    });

    it("starts with another chord when the user chose one", () => {
        mocks.chord = "Alt+J";
        render();

        const old = chordKey();
        expect(old.defaultPrevented).toBe(false);
        act(() => void press({ key: "j", altKey: true }));

        expect(typed().active).toBe(true);
    });

    it("skips a command that does not make sense now", () => {
        render();

        act(() => void chordKey());
        act(() => void press({ key: "m" }));
        act(() => void press({ key: "y" }));

        expect(typed().active).toBe(false);
    });

    it("stops listening after unmount", () => {
        const { unmount } = render();
        unmount();

        const event = chordKey();

        expect(event.defaultPrevented).toBe(false);
    });
});
