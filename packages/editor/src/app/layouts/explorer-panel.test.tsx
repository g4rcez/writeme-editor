import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const listeners = new Set<() => void>();
    return {
        listeners,
        open: true,
        /** Changes the state of the mocked store and tells the components that read it, as the real store does. */
        setStoreOpen(next: boolean) {
            mocks.open = next;
            for (const listener of listeners) {listener();}
        },
        width: 320,
        compact: false,
        setOpen: vi.fn(),
        setWidth: vi.fn(),
        focusEditor: vi.fn(),
    };
});

vi.mock("@/store/global.store", () => ({
    useGlobalStore: () => [{ width: mocks.width }, { setSidebarWidth: mocks.setWidth }],
}));
vi.mock("@/store/ui.store", async () => {
    const { useSyncExternalStore } = await import("react");
    return {
        useUIStore: () => {
            const open = useSyncExternalStore(
                (listener) => {
                    mocks.listeners.add(listener);
                    return () => mocks.listeners.delete(listener);
                },
                () => mocks.open,
            );
            return [{ open }];
        },
        uiDispatch: { setExplorerOpen: mocks.setOpen },
    };
});
vi.mock("@/app/hooks/use-is-compact", () => ({ useIsCompact: () => mocks.compact }));
vi.mock("@/app/hooks/use-escape-layer", () => ({ EscapeLevel: { sidebar: 10 }, useEscapeLayer: vi.fn() }));
vi.mock("@/lib/focus-editor", () => ({ focusActiveEditor: mocks.focusEditor }));
vi.mock("@/app/components/explorer/explorer-pane", () => ({
    ExplorerPane: () => (
        <div>
            <input aria-label="Filter files" />
            <div role="treeitem" tabIndex={0} aria-selected="false">first</div>
            <div role="treeitem" tabIndex={0} aria-selected="true">current</div>
        </div>
    ),
}));

const { ExplorerPanel } = await import("./explorer-panel");

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

describe("ExplorerPanel", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.open = true;
        mocks.compact = false;
        mocks.width = 320;
    });
    afterEach(cleanup);

    it("shows the explorer when it is open, and nothing inside it when it is closed", () => {
        mocks.open = false;
        const closed = render(<ExplorerPanel />);
        expect(screen.queryByText("current")).toBeNull();
        expect(closed.container.querySelector("aside")).toHaveAttribute("aria-hidden", "true");
        closed.unmount();

        mocks.open = true;
        render(<ExplorerPanel />);

        expect(screen.getByText("current")).toBeInTheDocument();
        expect(screen.getByRole("complementary", { name: "Explorer" })).toBeInTheDocument();
    });

    it("moves focus to the current file when it opens", async () => {
        render(<ExplorerPanel />);

        await act(frame);

        expect(screen.getByText("current")).toHaveFocus();
    });

    it("gives focus back to the editor when it closes with the focus inside", async () => {
        render(<ExplorerPanel />);
        await act(frame);

        act(() => mocks.setStoreOpen(false));

        expect(mocks.focusEditor).toHaveBeenCalled();
    });

    it("leaves focus alone when it closes while the editor has it", async () => {
        const editor = document.createElement("div");
        editor.tabIndex = 0;
        document.body.append(editor);
        render(<ExplorerPanel />);
        await act(frame);
        editor.focus();

        act(() => mocks.setStoreOpen(false));

        expect(mocks.focusEditor).not.toHaveBeenCalled();
        editor.remove();
    });

    it("resizes with the arrow keys from its left edge, within its limits", () => {
        render(<ExplorerPanel />);
        const handle = screen.getByRole("separator", { name: "Resize the explorer" });

        fireEvent.keyDown(handle, { key: "ArrowLeft" });
        expect(mocks.setWidth).toHaveBeenLastCalledWith(336);
        fireEvent.keyDown(handle, { key: "ArrowRight", shiftKey: true });
        expect(mocks.setWidth).toHaveBeenLastCalledWith(288);
        expect(handle).toHaveAttribute("aria-valuemin", "240");
    });

    it("closes when its backdrop is clicked", () => {
        render(<ExplorerPanel />);

        fireEvent.click(screen.getByRole("button", { name: "Close the explorer" }));

        expect(mocks.setOpen).toHaveBeenCalledWith(false);
    });

    it("starts closed in a narrow window, where it would cover the editor", () => {
        mocks.compact = true;

        render(<ExplorerPanel />);

        expect(mocks.setOpen).toHaveBeenCalledWith(false);
    });
});
