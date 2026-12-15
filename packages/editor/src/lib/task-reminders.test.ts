import { describe, expect, it } from "vitest";
import { Note } from "@/store/note";
import { notificationId } from "./reminder-notify";
import { dueReminders, remindersOfNote, updateReminderIndex } from "./reminder-index";
import { formatReminder, parseReminder, stripReminder } from "./task-reminders";

const AT = new Date(2026, 11, 15, 9, 0);
const note = (content: string, extra: Partial<Note> = {}) => Note.parse({ id: "n1", title: "Home", content, ...extra });

describe("task reminders", () => {
    it("reads and writes the token and rejects impossible times", () => {
        expect(parseReminder("call ⏰ 2026-12-15 09:00 mom")?.at).toEqual(AT);
        expect(formatReminder(AT)).toBe("⏰ 2026-12-15 09:00");
        expect(stripReminder("call mom ⏰ 2026-12-15 09:00")).toBe("call mom");
        expect(parseReminder("⏰ 2026-02-31 09:00")).toBeNull();
        expect(parseReminder("⏰ 2026-12-15 24:00")).toBeNull();
        expect(parseReminder("2026-12-15 09:00")).toBeNull();
    });

    it("takes reminders from open tasks only", () => {
        const content = "- [ ] call mom ⏰ 2026-12-15 09:00\n- [x] done ⏰ 2026-12-15 09:00\nplain ⏰ 2026-12-15 09:00";
        const [reminder, ...others] = remindersOfNote(note(content));
        expect(others).toEqual([]);
        expect(reminder).toMatchObject({ noteId: "n1", noteTitle: "Home", title: "call mom", at: AT.getTime(), url: "/note/n1?task=0&line=1" });
        expect(notificationId(reminder!.id)).toBeGreaterThan(0);
    });

    it("keeps the entry of a note listed without content and drops a removed note", () => {
        const index = updateReminderIndex({}, [note("- [ ] a ⏰ 2026-12-15 09:00")]);
        const stub = note("", { isStub: true });
        expect(updateReminderIndex(index, [stub])).toBe(index);
        expect(updateReminderIndex(index, [note("- [x] a ⏰ 2026-12-15 09:00")])).toEqual({});
        expect(updateReminderIndex(index, [Note.parse({ id: "other", content: "" })])).toEqual({});
        // Before the notes load, the stored index stays.
        expect(updateReminderIndex(index, [])).toBe(index);
    });

    it("raises a due reminder once and stays quiet about old ones", () => {
        const index = updateReminderIndex({}, [note("- [ ] a ⏰ 2026-12-15 09:00")]);
        const [due] = dueReminders(index, new Set(), AT.getTime() + 1000);
        expect(due?.title).toBe("a");
        expect(dueReminders(index, new Set([due!.id]), AT.getTime() + 1000)).toEqual([]);
        expect(dueReminders(index, new Set(), AT.getTime() - 1000)).toEqual([]);
        expect(dueReminders(index, new Set(), AT.getTime() + 25 * 60 * 60 * 1000)).toEqual([]);
    });
});
