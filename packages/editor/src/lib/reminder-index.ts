import type { Note } from "@/store/note";
import { isNoteStub } from "@/store/note";
import { parseOpenWorkspaceTasks } from "./workspace-tasks";

/**
 * The reminders of the workspace, kept apart from the notes. A folder workspace lists notes without their content, and
 * reading every note at start to find reminders would undo that. So each note is indexed when its content is loaded or
 * saved, and the index is stored.
 */

export type Reminder = {
    id: string;
    noteId: string;
    noteTitle: string;
    title: string;
    at: number;
    url: string;
};

export type ReminderIndex = Record<string, Array<Reminder>>;

export function remindersOfNote(note: Note): Array<Reminder> {
    if (!note.content.includes("⏰")) {return [];}
    return parseOpenWorkspaceTasks([note]).flatMap((task) => {
        if (!task.remindAt) {return [];}
        const at = task.remindAt.getTime();
        return [
            {
                // Editing other lines must not make a reminder that already fired look new.
                id: `${note.id}:${at}:${task.title}`,
                noteId: note.id,
                noteTitle: note.title,
                title: task.title,
                at,
                url: `/note/${encodeURIComponent(note.id)}?task=${task.taskIndex}&line=${task.line}`,
            },
        ];
    });
}

const cache = new WeakMap<Note, Array<Reminder>>();

/** The index after looking at `notes`, or the same object when nothing changed. */
export function updateReminderIndex(index: ReminderIndex, notes: ReadonlyArray<Note>): ReminderIndex {
    if (notes.length === 0) {return index;}
    const next: ReminderIndex = {};
    for (const note of notes) {
        if (isNoteStub(note)) {
            const known = index[note.id];
            if (known) {next[note.id] = known;}
            continue;
        }
        let reminders = cache.get(note);
        if (!reminders) {
            reminders = note.deletedAt ? [] : remindersOfNote(note);
            cache.set(note, reminders);
        }
        if (reminders.length > 0) {next[note.id] = reminders;}
    }
    return JSON.stringify(next) === JSON.stringify(index) ? index : next;
}

export const allReminders = (index: ReminderIndex): Array<Reminder> =>
    Object.values(index)
        .flat()
        .sort((left, right) => left.at - right.at);

/** A reminder missed by more than this, as after days with the app closed, stays quiet. */
const LATE_LIMIT = 24 * 60 * 60 * 1000;

export function dueReminders(index: ReminderIndex, fired: ReadonlySet<string>, now: number): Array<Reminder> {
    return allReminders(index).filter((item) => item.at <= now && now - item.at < LATE_LIMIT && !fired.has(item.id));
}
