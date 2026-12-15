import { useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { CommandContext } from "./command-types";
import { useTabActions } from "./use-tab-actions";

/** What commands need from the router and the tabs. Changes with the route, so read it when a command runs. */
export function useCommandContext(): CommandContext {
    const navigate = useNavigate();
    const { pathname, search } = useLocation();
    const tabs = useTabActions();
    return useMemo(() => ({ navigate, location: { pathname, search }, tabs }), [navigate, pathname, search, tabs]);
}
