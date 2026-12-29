import type { KeyboardEvent } from "react";
import { isEditableTarget } from "./tree-view/tree-view-utils";

/** Marks the filter field of a list, for `handleListFilterKeys`. */
export const LIST_FILTER_PROPS = { "data-list-filter": "true" } as const;

const FIRST_ROW = '[role="treeitem"], [data-note-row]';

const isTypedCharacter = (event: KeyboardEvent): boolean =>
    event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey;

/**
 * Typing on a row of a list filters the list: the field takes the focus before the browser writes the character, so the
 * character lands in it. In the field, the down arrow goes to the first row and Escape clears the filter.
 */
export function handleListFilterKeys(event: KeyboardEvent<HTMLElement>, clearFilter: () => void): void {
    // A dialog opened from a row is outside the list on the page, but its events still come through here.
    if (event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) {return;}
    const filter = event.currentTarget.querySelector<HTMLInputElement>("input[data-list-filter]");
    if (!filter) {return;}
    if (event.target === filter) {
        if (event.key === "ArrowDown") {
            const row = event.currentTarget.querySelector<HTMLElement>(FIRST_ROW);
            if (!row) {return;}
            event.preventDefault();
            row.focus();
        } else if (event.key === "Escape" && filter.value) {
            event.preventDefault();
            event.stopPropagation();
            clearFilter();
        }
        return;
    }
    if (!isTypedCharacter(event) || isEditableTarget(event.target)) {return;}
    filter.focus();
    filter.select();
}
