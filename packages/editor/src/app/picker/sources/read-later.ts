import { isReadItLaterNote, isSafeHttpUrl } from "@/lib/read-it-later-library";
import type { PickerItem, PickerSource } from "../types";
import { fuzzyFilter } from "./fuzzy-filter";
import { noteItem } from "./note-items";

export const readLaterSource: PickerSource = {
    id: "later",
    label: "Read later",
    dialogName: "Read it later",
    placeholder: "Find something to read…",
    empty: () => "Nothing saved to read yet.",
    items(query, env) {
        const items: Array<PickerItem> = env.notes
            .filter((note) => !note.deletedAt && isReadItLaterNote(note))
            .toSorted((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
            .map((note) => {
                const item = noteItem(note, env);
                const url = note.url;
                return {
                    ...item,
                    subtitle: url ?? item.subtitle,
                    actions:
                        url && isSafeHttpUrl(url)
                            ? [
                                  {
                                      id: "original",
                                      label: "open the original page",
                                      code: "KeyO",
                                      key: "Alt+O",
                                      run: () => void window.open(url, "_blank", "noopener,noreferrer"),
                                  },
                              ]
                            : [],
                };
            });
        return fuzzyFilter(items, query);
    },
};
