import { createElement } from "react";
import { notificationRef } from "@/app/notification-ref";
import { uiDispatch } from "@/store/ui.store";

/** A short message in the corner, for what an action of a list did. */
export function notifyDone(message: string, theme: "success" | "danger" = "success"): void {
    notificationRef.current?.(createElement("span", null, message), { theme, closable: true, timeout: 4000 });
}

export const reportFailure = (error: unknown, fallback: string): void =>
    uiDispatch.setError(error instanceof Error ? error.message : fallback);
