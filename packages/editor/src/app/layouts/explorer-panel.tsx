import { css } from "@g4rcez/components";
import { type CSSProperties, type KeyboardEvent, memo, useCallback, useEffect, useRef, useState } from "react";
import { AppSidebar } from "@/app/components/sidebar/app-sidebar";
import { EscapeLevel, useEscapeLayer } from "@/app/hooks/use-escape-layer";
import { useIsCompact } from "@/app/hooks/use-is-compact";
import { focusActiveEditor } from "@/lib/focus-editor";
import { useGlobalStore } from "@/store/global.store";
import { uiDispatch, useUIStore } from "@/store/ui.store";

const MIN_WIDTH = 240;
const MAX_WIDTH = 520;
const MAX_VIEWPORT_RATIO = 0.4;
const KEY_STEP = 16;
const FOCUS_WAIT_MS = 2000;

/** What to focus when the explorer opens: the current file, else the first item, else the filter field. */
const FOCUS_TARGETS = [
    '[role="treeitem"][aria-selected="true"]',
    '[role="treeitem"]',
    "input",
    '[data-sidebar-row][tabindex="0"]',
    "button",
];

/**
 * The sidebar at the left edge: the pages, the notes edited last and the file tree in one column. It is open on a first
 * run and remembers what the user chose with Ctrl/Cmd+B, `Ctrl/Cmd+; e`, its own button or the status line. Opening it by hand moves focus into it, and closing it gives
 * focus back to the editor, so the caret and the scroll position stay. Being open when the app starts leaves focus alone.
 */
export const ExplorerPanel = memo(function ExplorerPanel() {
    const [state, dispatch] = useGlobalStore((current) => ({ width: current.sidebarWidth }));
    const [ui] = useUIStore((current) => ({ open: current.explorerOpen }));
    const [viewport, setViewport] = useState(() => window.innerWidth);
    const [resizing, setResizing] = useState(false);
    const panel = useRef<HTMLDivElement>(null);
    const wasOpen = useRef(ui.open);
    const closedByWindow = useRef(false);
    const maxWidth = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(viewport * MAX_VIEWPORT_RATIO)));
    const width = Math.min(Math.max(state.width, MIN_WIDTH), maxWidth);
    const compact = useIsCompact();
    const close = useCallback(() => uiDispatch.setExplorerOpen(false), []);

    useEffect(() => {
        const update = (): void => setViewport(window.innerWidth);
        window.addEventListener("resize", update);
        return () => window.removeEventListener("resize", update);
    }, []);

    useEffect(() => {
        if (!resizing) {return;}
        const controller = new AbortController();
        const options = { signal: controller.signal };
        window.addEventListener(
            "mousemove",
            (event) => {
                const left = panel.current?.getBoundingClientRect().left ?? 0;
                const next = event.clientX - left;
                if (next >= MIN_WIDTH && next <= maxWidth) {dispatch.setSidebarWidth(next);}
            },
            options,
        );
        window.addEventListener("mouseup", () => setResizing(false), options);
        return () => controller.abort();
    }, [resizing, dispatch, maxWidth]);

    // In a narrow window it covers the editor, so it closes there, and comes back when the window is wide again.
    useEffect(() => {
        if (compact) {
            closedByWindow.current = closedByWindow.current || ui.open;
            if (ui.open) {uiDispatch.setExplorerOpen(false);}
            return;
        }
        if (!closedByWindow.current) {return;}
        closedByWindow.current = false;
        uiDispatch.setExplorerOpen(true);
    }, [compact]);

    useEffect(() => {
        const opened = ui.open && !wasOpen.current;
        const closed = !ui.open && wasOpen.current;
        wasOpen.current = ui.open;
        // Once the user opens it in a narrow window, what they do with it is theirs.
        if (opened) {closedByWindow.current = false;}
        if (closed) {
            const active = document.activeElement;
            // Closed from inside, or with the focus lost in the closing: the editor takes it back.
            if (!active || active === document.body || panel.current?.contains(active)) {focusActiveEditor();}
            return;
        }
        if (!opened) {return;}
        const root = panel.current;
        // The list can still be loading when the panel opens, so the first control to show up gets the focus.
        const focusFirstControl = (): boolean => {
            if (root?.contains(document.activeElement) && document.activeElement !== root) {return true;}
            for (const selector of FOCUS_TARGETS) {
                const target = root?.querySelector<HTMLElement>(selector);
                if (target) {
                    target.focus({ preventScroll: true });
                    return true;
                }
            }
            return false;
        };
        const observer = new MutationObserver(() => focusFirstControl() && observer.disconnect());
        const frame = requestAnimationFrame(() => {
            if (!focusFirstControl() && root) {observer.observe(root, { childList: true, subtree: true });}
        });
        const stop = window.setTimeout(() => observer.disconnect(), FOCUS_WAIT_MS);
        return () => {
            cancelAnimationFrame(frame);
            window.clearTimeout(stop);
            observer.disconnect();
        };
    }, [ui.open]);

    // Only an overlay closes on Escape. A panel that sits beside the editor stays, and Escape gives the editor the focus.
    useEscapeLayer(EscapeLevel.sidebar, ui.open && compact, close);

    const onPanelKeyDown = useCallback(
        (event: KeyboardEvent<HTMLElement>) => {
            if (event.key !== "Escape" || event.defaultPrevented || compact) {return;}
            event.preventDefault();
            focusActiveEditor();
        },
        [compact],
    );

    const onResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
        const step = event.shiftKey ? KEY_STEP * 2 : KEY_STEP;
        if (event.key === "ArrowRight") {
            event.preventDefault();
            dispatch.setSidebarWidth(Math.min(width + step, maxWidth));
        }
        if (event.key === "ArrowLeft") {
            event.preventDefault();
            dispatch.setSidebarWidth(Math.max(width - step, MIN_WIDTH));
        }
    };

    return (
        <>
            {ui.open && compact ? (
                <button type="button" className="writeme-explorer-backdrop" aria-label="Close the explorer" onClick={close} />
            ) : null}
            <aside
                ref={panel}
                aria-label="Explorer"
                aria-hidden={!ui.open}
                inert={!ui.open}
                onKeyDown={onPanelKeyDown}
                data-resizing={resizing || undefined}
                style={{ "--panel-w": `${width}px` } as CSSProperties}
                className={css("writeme-explorer-panel", ui.open ? "writeme-explorer-panel--open" : "writeme-explorer-panel--closed")}
            >
                <div className="writeme-explorer-panel-inner" style={{ width: `${width}px` }}>
                    {ui.open ? <AppSidebar /> : null}
                </div>
            </aside>
            {ui.open ? (
                <div
                    tabIndex={0}
                    role="separator"
                    aria-label="Resize the explorer"
                    aria-orientation="vertical"
                    aria-valuenow={width}
                    aria-valuemin={MIN_WIDTH}
                    aria-valuemax={maxWidth}
                    className="writeme-explorer-resize"
                    onKeyDown={onResizeKeyDown}
                    onMouseDown={() => setResizing(true)}
                />
            ) : null}
        </>
    );
});
