import { Capacitor } from "@capacitor/core";
import { notificationRef } from "@/app/notification-ref";
import { isElectron } from "./is-electron";
import { allReminders, type Reminder, type ReminderIndex } from "./reminder-index";

/** iOS keeps only the 64 next local notifications of an app. */
const MOBILE_LIMIT = 64;

export const usesSystemScheduler = (): boolean => Capacitor.isNativePlatform();

/** Ask for permission while the user acts, which browsers require. */
export async function requestReminderPermission(): Promise<void> {
    if (usesSystemScheduler()) {
        const { LocalNotifications } = await import("@capacitor/local-notifications");
        await LocalNotifications.requestPermissions();
        return;
    }
    if (typeof Notification !== "undefined" && Notification.permission === "default") {await Notification.requestPermission();}
}

/** Shows a reminder that is due now, on desktop and in the browser. */
export function showReminder(reminder: Reminder, open: (url: string) => void): void {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") {
        notificationRef.current?.(`${reminder.title} · ${reminder.noteTitle}`, { title: "Reminder", theme: "info" });
        return;
    }
    const notification = new Notification(reminder.title || "Reminder", { body: reminder.noteTitle, tag: reminder.id });
    notification.addEventListener("click", () => {
        if (isElectron()) {void window.electronAPI.app.showWindow();}
        window.focus();
        open(reminder.url);
    });
}

/** A stable positive 32-bit id, which the mobile plugin requires. */
export function notificationId(reminderId: string): number {
    let hash = 0;
    for (const character of reminderId) {hash = (hash * 31 + character.codePointAt(0)!) | 0;}
    return Math.abs(hash) || 1;
}

/** Hands the coming reminders to iOS and Android, which show them while the app is closed. */
export async function scheduleSystemReminders(index: ReminderIndex, now: number): Promise<void> {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const { notifications: pending } = await LocalNotifications.getPending();
    if (pending.length > 0) {await LocalNotifications.cancel({ notifications: pending.map(({ id }) => ({ id })) });}
    const upcoming = allReminders(index)
        .filter((reminder) => reminder.at > now)
        .slice(0, MOBILE_LIMIT);
    if (upcoming.length === 0) {return;}
    const { display } = await LocalNotifications.checkPermissions();
    if (display !== "granted") {return;}
    await LocalNotifications.schedule({
        notifications: upcoming.map((reminder) => ({
            id: notificationId(reminder.id),
            title: reminder.title || "Reminder",
            body: reminder.noteTitle,
            schedule: { at: new Date(reminder.at), allowWhileIdle: true },
            extra: { url: reminder.url },
        })),
    });
}

export async function onSystemReminderOpened(open: (url: string) => void): Promise<() => void> {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const handle = await LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
        const url: unknown = notification.extra?.url;
        if (typeof url === "string" && url.startsWith("/note/")) {open(url);}
    });
    return () => void handle.remove();
}
