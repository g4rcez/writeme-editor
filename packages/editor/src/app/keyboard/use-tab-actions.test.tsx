import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Tab } from "@/store/repositories/entities/tab";
import { TERMINAL_TAB_TYPE } from "@/lib/tab-target";
import { uiDispatch } from "@/store/ui.store";

const mocks = vi.hoisted(() => ({
    state: { tabs: [] as Array<Tab>, activeTabId: null, terminalSessions: [] as Array<{ id: string; title: string }> },
    dispatch: { removeTab: vi.fn(), setNote: vi.fn() },
}));

vi.mock("@/store/global.store", () => ({
    useGlobalStore: () => [mocks.state, mocks.dispatch],
}));
vi.mock("@/store/ui.store", () => ({
    uiDispatch: { setConfirm: vi.fn(), clearConfirm: vi.fn() },
}));

const { useTabActions } = await import("./use-tab-actions");

const tab = (overrides: Partial<Tab> & Pick<Tab, "id" | "noteId">): Tab => ({
    type: "tab",
    order: 0,
    project: "workspace-a",
    createdAt: new Date("2024-01-01T00:00:00.000Z"),
    updatedAt: new Date("2024-01-01T00:00:00.000Z"),
    scrollY: 0,
    ...overrides,
});

describe("useTabActions", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("confirms each terminal by name when closing all tabs", async () => {
        mocks.state.tabs = [
            tab({ id: "note-tab", noteId: "note-1", order: 0 }),
            tab({ id: "terminal-tab-1", noteId: "terminal-1", order: 1, type: TERMINAL_TAB_TYPE }),
            tab({ id: "terminal-tab-2", noteId: "terminal-2", order: 2, type: TERMINAL_TAB_TYPE }),
        ];
        mocks.state.terminalSessions = [
            { id: "terminal-1", title: "Build logs" },
            { id: "terminal-2", title: "Deploy shell" },
        ];
        const { result } = renderHook(() => useTabActions(), { wrapper: MemoryRouter });

        act(() => result.current.closeAll());
        await act(async () => {});

        expect(mocks.dispatch.removeTab).toHaveBeenCalledWith("note-tab");
        expect(uiDispatch.setConfirm).toHaveBeenLastCalledWith(
            expect.objectContaining({
                title: "Close Build logs?",
                message: 'Closing terminal "Build logs" will kill its running shell session.',
            }),
        );

        const first = vi.mocked(uiDispatch.setConfirm).mock.calls.at(-1)?.[0];
        await act(async () => first?.onConfirm());
        expect(mocks.dispatch.removeTab).toHaveBeenCalledWith("terminal-tab-1");
        expect(uiDispatch.setConfirm).toHaveBeenLastCalledWith(
            expect.objectContaining({ title: "Close Deploy shell?" }),
        );

        const second = vi.mocked(uiDispatch.setConfirm).mock.calls.at(-1)?.[0];
        await act(async () => second?.onConfirm());
        expect(mocks.dispatch.removeTab).toHaveBeenCalledWith("terminal-tab-2");
        expect(mocks.dispatch.setNote).toHaveBeenCalledWith(null);
    });
});
