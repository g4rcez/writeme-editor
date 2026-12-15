import { globalDispatch, globalState } from "@/store/global.store";
import { uiDispatch } from "@/store/ui.store";
import type { PickerItem, PickerSource } from "../types";
import { pickerDispatch } from "../picker-store";
import { fuzzyFilter } from "./fuzzy-filter";
import { notifyDone, reportFailure } from "./notify";

export const trashSource: PickerSource = {
    id: "trash",
    label: "Trash",
    dialogName: "Trash",
    placeholder: "Restore a note from the Trash…",
    empty: (_query, env) => (env.data.loaded ? "The Trash is empty." : "Loading the Trash…"),
    items(query, env) {
        const trashed = env.data.trashed;
        const restore = async (title: string, id: string): Promise<void> => {
            try {
                await globalDispatch.restoreNote(id);
                if (globalState().notes.some((note) => note.id === id)) {notifyDone(`"${title}" restored.`);}
                else {notifyDone(`Could not restore "${title}".`, "danger");}
            } catch (error) {
                reportFailure(error, `Could not restore "${title}".`);
            }
            pickerDispatch.reload();
        };
        const items: Array<PickerItem> = trashed.map((note) => ({
            id: `trashed:${note.id}`,
            title: note.title || "Untitled",
            tag: "Restore",
            keepOpen: true,
            actions: [],
            run: () => restore(note.title || "Untitled", note.id),
        }));
        const empty: Array<PickerItem> =
            trashed.length === 0
                ? []
                : [
                      {
                          id: "empty-trash",
                          title: "Empty the Trash…",
                          tag: `${trashed.length}`,
                          keepOpen: true,
                          actions: [],
                          run: () =>
                              uiDispatch.setConfirm({
                                  open: true,
                                  type: "danger",
                                  title: "Empty Trash",
                                  message: `All ${trashed.length} note${trashed.length === 1 ? "" : "s"} in the Trash will be permanently deleted.`,
                                  confirmText: "Empty Trash",
                                  onCancel: () => uiDispatch.clearConfirm(),
                                  onConfirm: () => {
                                      uiDispatch.clearConfirm();
                                      globalDispatch
                                          .emptyTrash()
                                          .then(() => {
                                              const { deleted, failed } = globalState().trashOutcome;
                                              notifyDone(`${deleted} deleted, ${failed} failed.`, failed ? "danger" : "success");
                                              pickerDispatch.reload();
                                          })
                                          .catch((error: unknown) => reportFailure(error, "Could not empty the Trash."));
                                  },
                              }),
                      },
                  ];
        return [...fuzzyFilter(items, query), ...(query.trim() ? [] : empty)];
    },
};
