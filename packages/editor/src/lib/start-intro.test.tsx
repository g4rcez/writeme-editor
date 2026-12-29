import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dismissIntro, showIntroAgain, useIntroSeen } from "./start-intro";

describe("start introduction", () => {
    beforeEach(() => localStorage.clear());
    afterEach(cleanup);

    it("shows until it is dismissed, and then stays gone after a reload", () => {
        const first = renderHook(() => useIntroSeen());
        expect(first.result.current).toBe(false);

        act(() => dismissIntro());
        expect(first.result.current).toBe(true);

        first.unmount();
        const reloaded = renderHook(() => useIntroSeen());
        expect(reloaded.result.current).toBe(true);
    });

    it("comes back when it is asked for again", () => {
        const view = renderHook(() => useIntroSeen());
        act(() => dismissIntro());
        expect(view.result.current).toBe(true);

        act(() => showIntroAgain());

        expect(view.result.current).toBe(false);
    });

    it("keeps working when the storage refuses", () => {
        const view = renderHook(() => useIntroSeen());
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = () => {
            throw new Error("blocked");
        };
        try {
            expect(() => act(() => dismissIntro())).not.toThrow();
        } finally {
            Storage.prototype.setItem = original;
        }
        expect(view.result.current).toBe(false);
    });
});
