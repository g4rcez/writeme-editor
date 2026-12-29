import { globalDispatch } from "@/store/global.store";
import { uiDispatch } from "@/store/ui.store";
import type { PickerItem, PickerSource } from "../types";
import { pickerDispatch } from "../picker-store";
import { fuzzyFilter } from "./fuzzy-filter";
import { notifyDone, reportFailure } from "./notify";

/** The dialog that a command opens takes focus, so it opens a moment after the picker has closed. */
const DIALOG_DELAY_MS = 50;

export const templatesSource: PickerSource = {
    id: "templates",
    label: "Templates",
    dialogName: "Templates",
    placeholder: "Create a note from a template…",
    empty: () => "No templates yet. Make one in Settings, Templates.",
    items(query, env) {
        const { navigate } = env.commandContext;
        const items: Array<PickerItem> = env.templates.map((template) => ({
            id: `template:${template.id}`,
            title: template.title,
            tag: "New note",
            actions: [
                { id: "edit", label: "edit", code: "KeyE", key: "Alt+E", run: () => navigate(`/templates/${template.id}`) },
                {
                    id: "delete",
                    label: "delete",
                    code: "Backspace",
                    key: "Alt+Backspace",
                    run: () =>
                        uiDispatch.setConfirm({
                            open: true,
                            type: "danger",
                            title: "Delete template?",
                            message: `"${template.title}" will be deleted. Notes made from it stay.`,
                            confirmText: "Delete template",
                            onCancel: () => uiDispatch.clearConfirm(),
                            onConfirm: () => {
                                uiDispatch.clearConfirm();
                                globalDispatch
                                    .deleteNote(template.id)
                                    .then(() => {
                                        window.dispatchEvent(new Event("templates:updated"));
                                        notifyDone(`"${template.title}" deleted.`);
                                        pickerDispatch.reload();
                                    })
                                    .catch((error: unknown) => reportFailure(error, "Could not delete the template."));
                            },
                        }),
                },
            ],
            run: () => {
                setTimeout(() => {
                    globalDispatch.setCreateNoteDialog({ isOpen: true, type: "note", templateId: template.id });
                }, DIALOG_DELAY_MS);
            },
        }));
        return fuzzyFilter(items, query);
    },
};
