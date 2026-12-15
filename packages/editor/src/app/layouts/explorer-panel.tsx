import { css } from "@g4rcez/components";
import { type CSSProperties, memo, useCallback, useEffect, useRef, useState } from "react";
import { ExplorerPane } from "@/app/components/explorer/explorer-pane";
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
const FOCUS_TARGETS = ['[role="treeitem"][aria-selected="true"]', '[role="treeitem"]', "input", "button"];

/**
 * The explorer, on the right. Hidden until it is asked for with Ctrl/Cmd+B, `Ctrl/Cmd+; e` or the status line. Opening
 * it moves focus into it, and closing it gives focus back to the editor, so the caret and the scroll position stay.
 */
export const ExplorerPanel = memo(function ExplorerPanel() {
    const [state, dispatch] = useGlobalStore((current) => ({ width: current.sidebarWidth }));
    const [ui] = useUIStore((current) => ({ open: current.explorerOpen }));
    const [viewport, setViewport] = useState(() => window.innerWidth);
    const [resizing, setResizing] = useState(false);
    const panel = useRef<HTMLDivElement>(null);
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
                const next = window.innerWidth - event.clientX;
                if (next >= MIN_WIDTH && next <= maxWidth) {dispatch.setSidebarWidth(next);}
            },
            options,
        );
        window.addEventListener("mouseup", () => setResizing(false), options);
        return () => controller.abort();
    }, [resizing, dispatch, maxWidth]);

    // On a narrow window it covers the editor, so it starts closed.
    useEffect(() => {
        if (compact) {uiDispatch.setExplorerOpen(false);}
    }, [compact]);

    useEffect(() => {
        if (!ui.open) {return;}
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
            const active = document.activeElement;
            // Closed from inside, or with the focus lost in the closing: the editor takes it back.
            if (!active || active === document.body || panel.current?.contains(active)) {focusActiveEditor();}
        };
    }, [ui.open]);

    useEscapeLayer(EscapeLevel.sidebar, ui.open, close);

    return (
        <>
            {ui.open ? (
                <button type="button" className="writeme-explorer-backdrop" aria-label="Close the explorer" onClick={close} />
            ) : null}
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
                    onMouseDown={() => setResizing(true)}
                    onKeyDown={(event) => {
                        const step = event.shiftKey ? KEY_STEP * 2 : KEY_STEP;
                        if (event.key === "ArrowLeft") {
                            event.preventDefault();
                            dispatch.setSidebarWidth(Math.min(width + step, maxWidth));
                        }
                        if (event.key === "ArrowRight") {
                            event.preventDefault();
                            dispatch.setSidebarWidth(Math.max(width - step, MIN_WIDTH));
                        }
                    }}
                />
            ) : null}
            <aside
                ref={panel}
                aria-label="Explorer"
                aria-hidden={!ui.open}
                inert={!ui.open}
                data-resizing={resizing || undefined}
                style={{ "--panel-w": `${width}px` } as CSSProperties}
                className={css("writeme-explorer-panel", ui.open ? "writeme-explorer-panel--open" : "writeme-explorer-panel--closed")}
            >
                <div className="writeme-explorer-panel-inner" style={{ width: `${width}px` }}>
                    {ui.open ? <ExplorerPane /> : null}
                </div>
            </aside>
        </>
    );
});
