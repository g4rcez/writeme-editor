import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type NoteJumpTarget, peekNoteJump, requestNoteJump, resetNoteJump, useNoteJump } from "./note-jump";

const target = (noteId = "a"): NoteJumpTarget => ({
    noteId,
    line: 3,
    lineText: "a needle here",
    lineOffset: 0,
    start: 2,
    end: 8,
    caseSensitive: false,
    matchIndex: 0,
});

describe("useNoteJump", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        resetNoteJump();
    });
    afterEach(() => vi.useRealTimers());

    it("gives an editor the jump that was asked before it mounted, once", () => {
        const apply = vi.fn(() => true);
        requestNoteJump(target());

        renderHook(() => useNoteJump("a", apply));

        expect(apply).toHaveBeenCalledTimes(1);
        expect(peekNoteJump("a")).toBeNull();
    });

    it("gives it to an editor that is already open", () => {
        const apply = vi.fn(() => true);
        renderHook(() => useNoteJump("a", apply));

        act(() => requestNoteJump(target()));

        expect(apply).toHaveBeenCalledWith(expect.objectContaining({ line: 3 }));
    });

    it("leaves the jump of one note to the editor of that note", () => {
        const apply = vi.fn(() => true);
        requestNoteJump(target("b"));

        renderHook(() => useNoteJump("a", apply));

        expect(apply).not.toHaveBeenCalled();
        expect(peekNoteJump("b")).not.toBeNull();
    });

    it("tries again while the note is not ready, then gives up", () => {
        const apply = vi.fn(() => false);
        requestNoteJump(target());
        renderHook(() => useNoteJump("a", apply));

        act(() => vi.advanceTimersByTime(100 * 10));
        expect(apply.mock.calls.length).toBeGreaterThan(5);

        act(() => vi.advanceTimersByTime(100 * 100));
        const calls = apply.mock.calls.length;
        act(() => vi.advanceTimersByTime(1000));

        expect(apply).toHaveBeenCalledTimes(calls);
        expect(peekNoteJump("a")).toBeNull();
    });

    it("stops trying when it is applied", () => {
        let ready = false;
        const apply = vi.fn(() => ready);
        requestNoteJump(target());
        renderHook(() => useNoteJump("a", apply));

        ready = true;
        act(() => vi.advanceTimersByTime(100));
        const calls = apply.mock.calls.length;
        act(() => vi.advanceTimersByTime(1000));

        expect(apply).toHaveBeenCalledTimes(calls);
    });

    it("applies the jump again when the editor undid it a moment later", () => {
        let held = false;
        const apply = vi.fn(() => {
            held = true;
            return true;
        });
        requestNoteJump(target());
        renderHook(() => useNoteJump("a", apply, () => held));
        expect(apply).toHaveBeenCalledTimes(1);

        held = false;
        act(() => vi.advanceTimersByTime(150));
        expect(apply).toHaveBeenCalledTimes(2);

        act(() => vi.advanceTimersByTime(2000));
        expect(apply).toHaveBeenCalledTimes(2);
    });

    it("leaves the editor alone when the jump held", () => {
        const apply = vi.fn(() => true);
        requestNoteJump(target());
        renderHook(() => useNoteJump("a", apply, () => true));

        act(() => vi.advanceTimersByTime(2000));

        expect(apply).toHaveBeenCalledTimes(1);
    });

    it("does nothing without a note, and stops when the editor goes away", () => {
        const apply = vi.fn(() => false);
        renderHook(() => useNoteJump(undefined, apply));
        const { unmount } = renderHook(() => useNoteJump("a", apply));
        unmount();

        act(() => requestNoteJump(target()));
        act(() => vi.advanceTimersByTime(1000));

        expect(apply).not.toHaveBeenCalled();
    });
});
