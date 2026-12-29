/** What a single key does on the start screen. */
export type StartKeyAction =
    | { kind: "new-note" }
    | { kind: "find" }
    | { kind: "search-text" }
    | { kind: "today" }
    | { kind: "settings" }
    | { kind: "open-recent"; index: number };

export const START_KEYS = {
    n: "new-note",
    f: "find",
    g: "search-text",
    t: "today",
    s: "settings",
} as const satisfies Record<string, StartKeyAction["kind"]>;

export type StartKeyEvent = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "repeat" | "defaultPrevented" | "isComposing">;

/**
 * The action of a key press on the start screen. Letters and the digits 1 to 9 only; a key with Ctrl, Cmd or Alt, a key
 * that is held down, one that something else already handled and one typed in an input method are left alone. A digit
 * needs a recent note to open.
 */
export function startKeyAction(event: StartKeyEvent, recentCount: number): StartKeyAction | null {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {return null;}
    if (event.repeat || event.defaultPrevented || event.isComposing) {return null;}
    const key = event.key.toLowerCase();
    if (/^[1-9]$/u.test(key)) {
        const index = Number(key) - 1;
        return index < recentCount ? { kind: "open-recent", index } : null;
    }
    const kind = (START_KEYS as Record<string, StartKeyAction["kind"] | undefined>)[key];
    if (!kind || kind === "open-recent") {return null;}
    return { kind } as StartKeyAction;
}

/** True when nothing has focus and nothing is open on top of the page, so a single key is not part of anything typed. */
export function startKeysAreFree(doc: Document = document): boolean {
    const active = doc.activeElement;
    if (active && active !== doc.body && active !== doc.documentElement) {return false;}
    return doc.querySelector('[role="dialog"]:not([aria-hidden="true"]), [role="alertdialog"], [role="menu"]') === null;
}
