function usesCommandKey(): boolean {
    return /Macintosh|Mac OS X|iPhone|iPad|iPod/.test(navigator.userAgent);
}

const getShortcutKeyLabel = (key: string): string => {
    const normalizedKey = key.toLocaleLowerCase();
    if (normalizedKey === "mod" || normalizedKey === "commandorcontrol") {return usesCommandKey() ? "⌘" : "Ctrl";}
    if (normalizedKey === "control" || normalizedKey === "ctrl") {return "Ctrl";}
    if (normalizedKey === "shift") {return "Shift";}
    if (normalizedKey === "alt") {return "Alt";}
    if (normalizedKey === "enter") {return "Enter";}
    if (normalizedKey === "escape") {return "Esc";}
    if (key.length === 1) {return key.toLocaleUpperCase();}
    return key;
};

export const mapShortcutOS = (s: string) => s.split("+").map(getShortcutKeyLabel).join(" + ");

/** A short form for small spaces: `⌘⇧F` on a Mac, `Ctrl+Shift+F` elsewhere. */
export function compactShortcut(s: string): string {
    const mac = usesCommandKey();
    const keys = s.split("+").map((key) => (mac && key.toLocaleLowerCase() === "shift" ? "⇧" : getShortcutKeyLabel(key)));
    return keys.join(mac ? "" : "+");
}
