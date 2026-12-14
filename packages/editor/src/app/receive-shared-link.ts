import { readShareDeepLink } from "@/lib/incoming-share";
import { globalDispatch } from "@/store/global.store";
import { uiDispatch } from "@/store/ui.store";

/** Opens the read-it-later dialog for what was shared. It needs no route, so startup navigation can't discard it. */
export function receiveSharedLink(event: Event): void {
    const shared = readShareDeepLink((event as CustomEvent<string>).detail);
    if (shared === undefined) {return;}
    if (shared) {
        globalDispatch.shareToReadItLater(shared);
        return;
    }
    uiDispatch.setAlert({
        open: true,
        type: "info",
        title: "Read it later",
        message: "Share a link to save it for later.",
    });
}
