import { type Editor, Extension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { formatReminder, parseReminder, REMINDER_PATTERN } from "@/lib/task-reminders";

export const OPEN_REMINDER_EVENT = "writeme:open-reminder";

type Range = { from: number; to: number; at: Date };

/** The reminder token of a paragraph. It is typed text, so it sits inside one text node. */
function findToken(paragraph: ProseMirrorNode, start: number): Range | null {
    let found: Range | null = null;
    paragraph.descendants((node, offset) => {
        const token = node.isText ? parseReminder(node.text ?? "") : null;
        if (!token) {return;}
        const from = start + offset + token.index;
        found ??= { from, to: from + token.length, at: token.at };
    });
    return found;
}

function taskParagraph(editor: Editor): { paragraph: ProseMirrorNode; start: number } | null {
    const { $from } = editor.state.selection;
    for (let depth = $from.depth; depth > 0; depth--) {
        if ($from.node(depth).type.name !== "taskItem") {continue;}
        const paragraph = $from.node(depth).firstChild;
        return paragraph?.isTextblock ? { paragraph, start: $from.before(depth) + 2 } : null;
    }
    return null;
}

export function currentReminder(editor: Editor): Date | null {
    const task = taskParagraph(editor);
    return task ? (findToken(task.paragraph, task.start)?.at ?? null) : null;
}

/** Sets, changes or removes the reminder of the task at the caret. A plain line becomes a task first. */
export function setReminder(editor: Editor, at: Date | null): void {
    if (!taskParagraph(editor)) {
        if (!at) {return;}
        editor.chain().focus().toggleTaskList().run();
    }
    const task = taskParagraph(editor);
    if (!task) {return;}
    const { state, view } = editor;
    const current = findToken(task.paragraph, task.start);
    const tr = state.tr;
    if (current && at) {
        tr.insertText(formatReminder(at), current.from, current.to);
    } else if (current) {
        const spaceBefore = current.from > task.start && state.doc.textBetween(current.from - 1, current.from) === " ";
        tr.delete(spaceBefore ? current.from - 1 : current.from, current.to);
    } else if (at) {
        // A finished task ends in its completion time, which stays last.
        let end = task.start + task.paragraph.content.size;
        const last = task.paragraph.lastChild;
        if (last?.marks.some((mark) => mark.type.name === "subscript")) {end -= last.nodeSize;}
        const needsSpace = end > task.start && !/\s$/.test(state.doc.textBetween(task.start, end));
        tr.insert(end, state.schema.text(`${needsSpace ? " " : ""}${formatReminder(at)}`));
    }
    view.dispatch(tr);
    view.focus();
}

function decorate(doc: ProseMirrorNode): DecorationSet {
    const decorations: Array<Decoration> = [];
    doc.descendants((node, pos) => {
        if (node.type.name !== "taskItem" || !node.firstChild?.isTextblock) {return;}
        const range = findToken(node.firstChild, pos + 2);
        if (!range) {return;}
        const isOverdue = !node.attrs.checked && range.at.getTime() < Date.now();
        decorations.push(
            Decoration.inline(range.from, range.to, {
                class: `writeme-reminder${isOverdue ? " writeme-reminder-overdue" : ""}`,
                title: "Change the reminder",
            }),
        );
    });
    return DecorationSet.create(doc, decorations);
}

export const openReminderDialog = (editor: Editor): void => {
    window.dispatchEvent(new CustomEvent(OPEN_REMINDER_EVENT, { detail: editor }));
};

export const TaskReminder = Extension.create({
    name: "taskReminder",
    addProseMirrorPlugins() {
        const editor = this.editor;
        return [
            new Plugin({
                state: {
                    init: (_, state) => decorate(state.doc),
                    apply: (tr, previous) => (tr.docChanged ? decorate(tr.doc) : previous),
                },
                props: {
                    decorations(state) {
                        return this.getState(state);
                    },
                    handleClick(view, pos, event) {
                        const chip = (event.target as HTMLElement).closest?.(".writeme-reminder");
                        if (!chip || !view.editable || !REMINDER_PATTERN.test(chip.textContent ?? "")) {return false;}
                        editor.commands.setTextSelection(pos);
                        openReminderDialog(editor);
                        return true;
                    },
                },
            }),
        ];
    },
});
