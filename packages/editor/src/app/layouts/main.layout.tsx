import { motion, useReducedMotion } from "motion/react";
import { lazy, Suspense, useMemo } from "react";
import { Group, Panel } from "react-resizable-panels";
import { useLocation, useOutlet } from "react-router-dom";
import { FilePlusIcon } from "@phosphor-icons/react/dist/csr/FilePlus";
import { StatusLine } from "@/app/components/status-line";
import { mapShortcutOS } from "@/app/elements/shortcut-items";
import { TabsBar } from "@/app/components/tabs-bar";
import { FEATURES } from "@/lib/build-features";
import { isMobile } from "@/lib/platform";
import { getCurrentRouteTabTarget, isTerminalTab } from "@/lib/tab-target";
import { useGlobalStore } from "@/store/global.store";
import { useJsonDrop } from "../hooks/use-json-drop";
import { ExplorerPanel } from "./explorer-panel";

const MobileFileActions = lazy(() =>
    import("@/app/components/mobile-file-actions").then((m) => ({ default: m.MobileFileActions })),
);
// brings the terminal emulator and its shell, so it loads with the first terminal tab
const TerminalWorkspace = lazy(() =>
    import("@/app/components/terminal/terminal-workspace").then((m) => ({ default: m.TerminalWorkspace })),
);

const routeTransition = {
    duration: 0.12,
    ease: [0.22, 1, 0.36, 1] as const,
};

function RouteTransitionOutlet() {
    const location = useLocation();
    const outlet = useOutlet();
    const shouldReduceMotion = useReducedMotion();
    const routeKey = `${location.pathname}${location.search}`;

    return (
        <motion.div
            key={routeKey}
            animate={{ opacity: 1 }}
            className="w-full h-full min-h-0"
            initial={shouldReduceMotion ? false : { opacity: 0.4 }}
            transition={shouldReduceMotion ? { duration: 0 } : routeTransition}
        >
            {outlet}
        </motion.div>
    );
}

const getRouteLabel = (pathname: string): string => {
    if (pathname === "/") {return "Home";}
    if (pathname.startsWith("/note/")) {return "Note";}
    if (pathname.startsWith("/notes")) {return "All notes";}
    if (pathname.startsWith("/chat")) {return "Workspace AI";}
    if (pathname.startsWith("/settings")) {return "Settings";}
    if (pathname.startsWith("/calendar")) {return "Calendar";}
    if (pathname.startsWith("/today")) {return "Today";}
    if (pathname.startsWith("/tasks")) {return "Open tasks";}
    if (pathname.startsWith("/views")) {return "Views";}
    if (pathname.startsWith("/groups")) {return "Groups";}
    return "Workspace";
};

export const MainLayout = () => {
    useJsonDrop();
    const location = useLocation();
    const [state, dispatch] = useGlobalStore((s) => ({
        tabs: s.tabs,
        notes: s.notes,
        note: s.note,
        activeTabId: s.activeTabId,
        directory: s.directory,
        terminalSessions: s.terminalSessions,
        restoredTerminalSessionIds: s.restoredTerminalSessionIds,
    }));
    const routeLabel = getRouteLabel(location.pathname);

    const openCreateNote = () => dispatch.setCreateNoteDialog({ isOpen: true, type: "note" });

    const currentTarget = useMemo(
        () => getCurrentRouteTabTarget(location.pathname, location.search),
        [location.pathname, location.search],
    );
    const activeTerminalSessionId = currentTarget?.type === "terminal" ? currentTarget.id : null;

    return (
        <div className="writeme-layout">
            <div className="writeme-layout-body">
                <main
                    className="writeme-layout-main"
                    aria-label={routeLabel === "Note" ? "Editor workspace" : routeLabel}
                >
                    <header className="writeme-app-header">
                        <div className="writeme-app-header-tabs">
                            <TabsBar
                                tabs={state.tabs}
                                dispatch={dispatch}
                                notes={state.notes}
                                directory={state.directory}
                                activeTabId={state.activeTabId}
                                terminalSessions={state.terminalSessions}
                            />
                        </div>
                        <div className="writeme-app-header-actions">
                            {isMobile() && (
                                <Suspense fallback={null}>
                                    <MobileFileActions />
                                </Suspense>
                            )}
                            <button
                                type="button"
                                className="writeme-header-action"
                                aria-label="New note"
                                title={`New note (${mapShortcutOS("Mod+N")})`}
                                onClick={openCreateNote}
                            >
                                <FilePlusIcon size={17} aria-hidden="true" />
                            </button>
                        </div>
                    </header>
                    <Group orientation="vertical" className="flex-1 min-h-0">
                        <Panel defaultSize={100} minSize={30} className="min-h-0">
                            <div className="writeme-main-surface relative w-full h-full min-h-0 bg-background">
                                <div className={activeTerminalSessionId ? "hidden" : "w-full h-full min-h-0"}>
                                    <div
                                        id="main-scroll-container"
                                        className="writeme-scroll-container h-full print:block print:h-auto"
                                    >
                                        <RouteTransitionOutlet />
                                    </div>
                                </div>
                                {FEATURES.terminal && !isMobile() && state.tabs.some(isTerminalTab) && (
                                    <Suspense fallback={null}>
                                        <TerminalWorkspace
                                            tabs={state.tabs}
                                            terminalSessions={state.terminalSessions}
                                            restoredTerminalSessionIds={state.restoredTerminalSessionIds}
                                            activeSessionId={activeTerminalSessionId}
                                            directory={state.directory}
                                            dispatch={dispatch}
                                            className={activeTerminalSessionId ? "block" : "hidden"}
                                        />
                                    </Suspense>
                                )}
                            </div>
                        </Panel>
                    </Group>
                    <StatusLine />
                </main>
                <ExplorerPanel />
            </div>
        </div>
    );
};
