import { useEffect } from "react";
import { useShortcuts } from "@/app/elements/shortcut-items";
import { useGlobalStore } from "@/store/global.store";

/** What the command palette needs while it is closed: its shortcuts and the note groups. */
export function CommandBindings() {
    const [, dispatch] = useGlobalStore(() => ({}));
    useShortcuts();
    useEffect(() => {
        dispatch.loadGroups();
    }, []);
    return null;
}
