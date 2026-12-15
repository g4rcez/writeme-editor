import { Dates } from "./dates";

/** `⏰ 2026-12-15 09:00` at any place in a task line, as Obsidian Tasks writes it. */
export const REMINDER_PATTERN = /⏰️? ?(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/u;

export type ReminderToken = { at: Date; index: number; length: number };

export function parseReminder(text: string): ReminderToken | null {
    const match = REMINDER_PATTERN.exec(text);
    if (!match) {return null;}
    const [year, month, day, hours, minutes] = match.slice(1).map(Number) as [number, number, number, number, number];
    const at = new Date(year, month - 1, day, hours, minutes);
    // The Date constructor rolls 31 February over into March; such a token is not a time.
    const isReal = at.getMonth() === month - 1 && at.getDate() === day && at.getHours() === hours && minutes < 60;
    return isReal ? { at, index: match.index, length: match[0].length } : null;
}

export const formatReminder = (at: Date): string => `⏰ ${Dates.yearMonthDay(at)} ${Dates.time(at)}`;

export const stripReminder = (text: string): string => {
    const token = parseReminder(text);
    if (!token) {return text;}
    return `${text.slice(0, token.index)}${text.slice(token.index + token.length)}`.replaceAll(/\s{2,}/g, " ").trim();
};
