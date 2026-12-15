import type { Editor } from "@tiptap/core";
import { Button, Input, Modal } from "@g4rcez/components";
import { type ChangeEvent, type SubmitEvent, useEffect, useState } from "react";
import { currentReminder, OPEN_REMINDER_EVENT, setReminder } from "@/app/elements/reminder";
import { Dates } from "@/lib/dates";
import { requestReminderPermission } from "@/lib/reminder-notify";

const toInput = (at: Date): string => `${Dates.yearMonthDay(at)}T${Dates.time(at)}`;

/** The next full hour, a likely time to be reminded at. */
function suggestedTime(now: Date): Date {
    const next = new Date(now);
    next.setHours(next.getHours() + 1, 0, 0, 0);
    return next;
}

export function ReminderDialog() {
    const [editor, setEditor] = useState<Editor | null>(null);
    const [value, setValue] = useState("");
    const [existing, setExisting] = useState(false);

    useEffect(() => {
        const onOpen = (event: Event) => {
            if (!(event instanceof CustomEvent)) {return;}
            const target = event.detail as Editor;
            const current = currentReminder(target);
            setExisting(current !== null);
            setValue(toInput(current ?? suggestedTime(new Date())));
            setEditor(target);
        };
        window.addEventListener(OPEN_REMINDER_EVENT, onOpen);
        return () => window.removeEventListener(OPEN_REMINDER_EVENT, onOpen);
    }, []);

    const close = () => setEditor(null);
    const onChange = (event: ChangeEvent<HTMLInputElement>) => setValue(event.target.value);
    const onRemove = () => {
        if (editor) {setReminder(editor, null);}
        close();
    };
    const onSubmit = (event: SubmitEvent) => {
        event.preventDefault();
        const at = new Date(value);
        if (!editor || Number.isNaN(at.getTime())) {return;}
        setReminder(editor, at);
        requestReminderPermission().catch((error: unknown) => console.error("Reminder permission failed:", error));
        close();
    };

    return (
        <Modal open={editor !== null} animate={false} onChange={close} title="Reminder" className="max-w-sm">
            <form onSubmit={onSubmit} className="flex flex-col gap-4">
                <Input required type="datetime-local" title="Remind me at" value={value} onChange={onChange} />
                <div className="flex gap-2 justify-end">
                    {existing ? (
                        <Button type="button" theme="ghost-muted" onClick={onRemove}>
                            Remove
                        </Button>
                    ) : null}
                    <Button type="submit">Save</Button>
                </div>
            </form>
        </Modal>
    );
}
