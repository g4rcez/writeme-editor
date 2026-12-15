import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { isElectron } from "@/lib/is-electron";
import type { TabNavigationShortcut } from "@/lib/keyboard-shortcuts";
import { suppressNoteRouteTabOpen } from "@/lib/note-route-tab-open-suppression";
import { getPreviousTabAfterClose } from "@/lib/tab-closing";
import { getCycledTabTarget, getTabTargetAtIndex, type TabCycleDirection } from "@/lib/tab-cycling";
import {
    findTabByTarget,
    getCurrentRouteTabTarget,
    getRouteForTab,
    getTabTarget,
    isAiChatTab,
    isTerminalTab,
} from "@/lib/tab-target";
import { useGlobalStore } from "@/store/global.store";
import { uiDispatch } from "@/store/ui.store";
import type { TabActions } from "./command-types";

/** Switching, cycling and closing tabs, shared by the keyboard commands and the command palette. */
export function useTabActions(): TabActions {
    const navigate = useNavigate();
    const location = useLocation();
    const [state, dispatch] = useGlobalStore((current) => ({
        tabs: current.tabs,
        activeTabId: current.activeTabId,
        terminalSessions: current.terminalSessions,
    }));

    const navigateToTab = useCallback(
        async (tab: (typeof state.tabs)[number]): Promise<void> => {
            const target = getTabTarget(tab);
            if (target.type === "note") {
                await dispatch.selectNoteById(target.id);
            } else if (target.type === "ai-chat") {
                await dispatch.addAiChatTab(target.id);
            } else {
                await dispatch.addTerminalTab(target.id);
            }
            navigate(getRouteForTab(tab));
        },
        [dispatch, navigate],
    );

    // Keyboard tab switching should mirror clicking a tab link: route first, then
    // the destination page synchronizes active tab state to avoid a two-step render.
    const navigateToTabRoute = useCallback(
        (tab: (typeof state.tabs)[number]): void => {
            navigate(getRouteForTab(tab));
        },
        [navigate],
    );

    const confirmTerminalClose = useCallback(
        (sessionId: string, onConfirm: () => void): void => {
            const title = state.terminalSessions.find((session) => session.id === sessionId)?.title ?? "Terminal";
            uiDispatch.setConfirm({
                open: true,
                type: "danger",
                title: `Close ${title}?`,
                message: `Closing terminal "${title}" will kill its running shell session.`,
                confirmText: "Close Terminal",
                onConfirm: () => {
                    uiDispatch.clearConfirm();
                    onConfirm();
                },
                onCancel: () => uiDispatch.clearConfirm(),
            });
        },
        [state.terminalSessions],
    );

    const cycle = useCallback(
        (direction: TabCycleDirection): void => {
            const currentTarget = getCurrentRouteTabTarget(location.pathname, location.search);
            const nextTarget = getCycledTabTarget({
                tabs: state.tabs,
                currentTarget,
                activeTabId: state.activeTabId,
                direction,
            });
            if (!nextTarget) {return;}
            const nextTab = findTabByTarget(state.tabs, nextTarget);
            if (!nextTab) {return;}
            navigateToTabRoute(nextTab);
        },
        [location.pathname, location.search, navigateToTabRoute, state.activeTabId, state.tabs],
    );

    const select = useCallback(
        (shortcut: TabNavigationShortcut): void => {
            const nextTarget = getTabTargetAtIndex({
                tabs: state.tabs,
                index: shortcut.type === "last" ? "last" : shortcut.index,
            });
            if (!nextTarget) {return;}
            const nextTab = findTabByTarget(state.tabs, nextTarget);
            if (!nextTab) {return;}
            navigateToTabRoute(nextTab);
        },
        [navigateToTabRoute, state.tabs],
    );

    const closeCurrent = useCallback(async (): Promise<void> => {
        if (state.tabs.length === 0) {
            if (isElectron()) {await window.electronAPI.app.hideToTray();}
            return;
        }

        const currentTarget = getCurrentRouteTabTarget(location.pathname, location.search);
        const currentTab =
            findTabByTarget(state.tabs, currentTarget) ?? state.tabs.find((tab) => tab.id === state.activeTabId);
        if (!currentTab) {return;}

        const closeTab = async (): Promise<void> => {
            const nextTab = getPreviousTabAfterClose(state.tabs, currentTab.id);
            if (!isAiChatTab(currentTab) && !isTerminalTab(currentTab)) {
                suppressNoteRouteTabOpen(currentTab.noteId);
            }

            if (nextTab) {
                await navigateToTab(nextTab);
                await dispatch.removeTab(currentTab.id);
                return;
            }

            dispatch.activeTabId(null);
            navigate("/", { replace: true });
            await dispatch.removeTab(currentTab.id);
        };

        if (isTerminalTab(currentTab)) {
            confirmTerminalClose(currentTab.noteId, () => {
                void closeTab();
            });
            return;
        }

        await closeTab();
    }, [
        confirmTerminalClose,
        dispatch,
        location.pathname,
        location.search,
        navigate,
        navigateToTab,
        state.activeTabId,
        state.tabs,
    ]);

    const closeAll = useCallback((): void => {
        const tabsToClose = [...state.tabs].sort((a, b) => a.order - b.order);
        for (const tab of tabsToClose) {
            if (!isAiChatTab(tab) && !isTerminalTab(tab)) {suppressNoteRouteTabOpen(tab.noteId);}
        }

        const closeAt = (index: number): void => {
            const tab = tabsToClose[index];
            if (!tab) {
                dispatch.setNote(null);
                navigate("/", { replace: true });
                return;
            }

            const closeAndContinue = async (): Promise<void> => {
                await dispatch.removeTab(tab.id);
                closeAt(index + 1);
            };

            if (!isTerminalTab(tab)) {
                void closeAndContinue();
                return;
            }
            confirmTerminalClose(tab.noteId, () => {
                void closeAndContinue();
            });
        };

        closeAt(0);
    }, [confirmTerminalClose, dispatch, navigate, state.tabs]);

    return { cycle, select, closeCurrent, closeAll };
}
