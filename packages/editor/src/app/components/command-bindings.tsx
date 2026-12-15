import { useEffect } from "react";
import { useGlobalStore } from "@/store/global.store";

/** What the command palette needs while it is closed: the note groups. */
export function CommandBindings() {
    const [, dispatch] = useGlobalStore(() => ({}));
    useEffect(() => {
        dispatch.loadGroups();
    }, []);
    return null;
}
