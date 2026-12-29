import { createElement } from "react";
import { notificationRef } from "@/app/notification-ref";

/** A short message in the corner, for what an action of a list did. */
export function notifyDone(message: string, theme: "success" | "danger" = "success"): void {
    notificationRef.current?.(createElement("span", null, message), { theme, closable: true, timeout: 4000 });
}

/** Says that an action of a list failed. The error page only shows when no note is open, so this is a message instead. */
export const reportFailure = (error: unknown, fallback: string): void =>
    notifyDone(error instanceof Error ? error.message : fallback, "danger");
