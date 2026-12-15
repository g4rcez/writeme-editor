import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { dueReminders, type ReminderIndex, updateReminderIndex } from "@/lib/reminder-index";
import {
    onSystemReminderOpened,
    scheduleSystemReminders,
    showReminder,
    usesSystemScheduler,
} from "@/lib/reminder-notify";
import { useGlobalStore } from "@/store/global.store";

const CHECK_EVERY = 15_000;
const FIRED_KEY = "writeme.reminders.fired";
const FIRED_LIMIT = 500;

const indexKey = (workspace: string | null): string => `writeme.reminders.index:${workspace ?? ""}`;

function read<T>(key: string, fallback: T): T {
    try {
        return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
    } catch {
        return fallback;
    }
}

const reportError = (error: unknown): void => console.error("Reminders failed:", error);

/** Keeps the reminder index up to date and raises the reminders that come due. Mounted once, in the main window. */
export function useReminders(): void {
    const [state] = useGlobalStore((current) => ({ notes: current.notes, directory: current.directory }));
    const navigate = useNavigate();
    const navigateRef = useRef(navigate);
    navigateRef.current = navigate;
    const index = useRef<ReminderIndex>({});
    const workspace = useRef<string | null | undefined>(undefined);

    useEffect(() => {
        const key = indexKey(state.directory);
        const isNewWorkspace = workspace.current !== state.directory;
        if (isNewWorkspace) {
            workspace.current = state.directory;
            index.current = read<ReminderIndex>(key, {});
        }
        const next = updateReminderIndex(index.current, state.notes);
        const changed = next !== index.current;
        index.current = next;
        if (changed) {localStorage.setItem(key, JSON.stringify(next));}
        if (usesSystemScheduler() && (changed || isNewWorkspace)) {
            scheduleSystemReminders(next, Date.now()).catch(reportError);
        }
    }, [state.notes, state.directory]);

    useEffect(() => {
        const open = (url: string) => navigateRef.current(url);
        if (usesSystemScheduler()) {
            const listening = onSystemReminderOpened(open);
            listening.catch(reportError);
            return () => void listening.then((stop) => stop()).catch(reportError);
        }
        // A short repeated check also catches up after the computer sleeps, which a single long timer would not.
        const check = () => {
            const fired = read<Array<string>>(FIRED_KEY, []);
            const due = dueReminders(index.current, new Set(fired), Date.now());
            if (due.length === 0) {return;}
            localStorage.setItem(FIRED_KEY, JSON.stringify([...fired, ...due.map((item) => item.id)].slice(-FIRED_LIMIT)));
            for (const reminder of due) {showReminder(reminder, open);}
        };
        const timer = setInterval(check, CHECK_EVERY);
        check();
        return () => clearInterval(timer);
    }, []);
}
