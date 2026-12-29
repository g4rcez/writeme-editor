import { fzfScore } from "@/lib/note-search";
import type { PickerItem } from "../types";

/** The items that match what was typed, best match first. All of them, in their order, when nothing is typed. */
export function fuzzyFilter(items: ReadonlyArray<PickerItem>, query: string, text: (item: PickerItem) => string = (item) => item.title): Array<PickerItem> {
    const typed = query.trim();
    if (!typed) {return [...items];}
    return items
        .flatMap((item) => {
            const score = fzfScore(typed, text(item));
            return score === null ? [] : [{ item, score }];
        })
        .toSorted((left, right) => right.score - left.score)
        .map(({ item }) => item);
}
