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
        escapeLayer: vi.fn(),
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
vi.mock("@/app/hooks/use-escape-layer", () => ({ EscapeLevel: { sidebar: 10 }, useEscapeLayer: mocks.escapeLayer }));
vi.mock("@/lib/focus-editor", () => ({ focusActiveEditor: mocks.focusEditor }));
vi.mock("@/app/components/sidebar/app-sidebar", () => ({
    AppSidebar: () => (
        <div>
            <input aria-label="Filter files" />
            <div role="treeitem" tabIndex={0} aria-selected="false">first</div>
            <div role="treeitem" tabIndex={0} aria-selected="true">current</div>
        </div>
    ),
}));

const { ExplorerPanel } = await import("./explorer-panel");

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** What the browser does when the window gets wider: the component reads the width again. */
const widenWindow = (): void => {
    window.innerWidth += 1;
    window.dispatchEvent(new Event("resize"));
};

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

    it("leaves focus alone when it is open as the app starts", async () => {
        const editor = document.createElement("div");
        editor.tabIndex = 0;
        document.body.append(editor);
        editor.focus();

        render(<ExplorerPanel />);
        await act(frame);

        expect(editor).toHaveFocus();
        editor.remove();
    });

    it("moves focus to the current file when it is opened", async () => {
        mocks.open = false;
        render(<ExplorerPanel />);

        act(() => mocks.setStoreOpen(true));
        await act(frame);

        expect(screen.getByText("current")).toHaveFocus();
    });

    it("gives focus back to the editor on Escape without closing, beside the editor", () => {
        render(<ExplorerPanel />);

        fireEvent.keyDown(screen.getByText("current"), { key: "Escape" });

        expect(mocks.focusEditor).toHaveBeenCalledOnce();
        expect(mocks.setOpen).not.toHaveBeenCalledWith(false);
        expect(mocks.escapeLayer).toHaveBeenLastCalledWith(10, false, expect.any(Function));
    });

    it("closes on Escape when it covers the editor", () => {
        mocks.compact = true;
        mocks.open = true;
        render(<ExplorerPanel />);

        expect(mocks.escapeLayer).toHaveBeenLastCalledWith(10, true, expect.any(Function));
    });

    it("gives focus back to the editor when it closes with the focus inside", async () => {
        render(<ExplorerPanel />);
        screen.getByText("current").focus();

        act(() => mocks.setStoreOpen(false));

        expect(mocks.focusEditor).toHaveBeenCalled();
    });

    it("leaves focus alone when it closes while the editor has it", async () => {
        const editor = document.createElement("div");
        editor.tabIndex = 0;
        document.body.append(editor);
        render(<ExplorerPanel />);
        editor.focus();

        act(() => mocks.setStoreOpen(false));

        expect(mocks.focusEditor).not.toHaveBeenCalled();
        editor.remove();
    });

    it("resizes with the arrow keys from its right edge, within its limits", () => {
        render(<ExplorerPanel />);
        const handle = screen.getByRole("separator", { name: "Resize the explorer" });

        fireEvent.keyDown(handle, { key: "ArrowRight" });
        expect(mocks.setWidth).toHaveBeenLastCalledWith(336);
        fireEvent.keyDown(handle, { key: "ArrowLeft", shiftKey: true });
        expect(mocks.setWidth).toHaveBeenLastCalledWith(288);
        expect(handle).toHaveAttribute("aria-valuemin", "240");
    });

    it("has no backdrop beside the editor", () => {
        render(<ExplorerPanel />);

        expect(screen.queryByRole("button", { name: "Close the explorer" })).toBeNull();
    });

    it("closes when its backdrop is clicked, where it covers the editor", () => {
        mocks.compact = true;
        render(<ExplorerPanel />);

        fireEvent.click(screen.getByRole("button", { name: "Close the explorer" }));

        expect(mocks.setOpen).toHaveBeenCalledWith(false);
    });

    it("starts closed in a narrow window, where it would cover the editor", () => {
        mocks.compact = true;

        render(<ExplorerPanel />);

        expect(mocks.setOpen).toHaveBeenCalledWith(false);
    });

    it("opens again when the window is wide again after it closed the sidebar", () => {
        mocks.compact = true;
        render(<ExplorerPanel />);
        act(() => mocks.setStoreOpen(false));
        mocks.compact = false;

        act(widenWindow);

        expect(mocks.setOpen).toHaveBeenLastCalledWith(true);
    });

    it("does not open a sidebar again when the user had opened and closed it in the narrow window", () => {
        mocks.compact = true;
        render(<ExplorerPanel />);
        act(() => mocks.setStoreOpen(false));
        act(() => mocks.setStoreOpen(true));
        act(() => mocks.setStoreOpen(false));
        mocks.compact = false;
        mocks.setOpen.mockClear();

        act(widenWindow);

        expect(mocks.setOpen).not.toHaveBeenCalled();
    });

    it("does not open a sidebar that the user closed when the window gets wide", () => {
        mocks.open = false;
        mocks.compact = true;
        render(<ExplorerPanel />);
        mocks.compact = false;

        act(widenWindow);

        expect(mocks.setOpen).not.toHaveBeenCalled();
    });
});
