import { type JSX, useEffect, useRef, useState } from "react";
import { mapShortcutOS } from "@/app/elements/shortcut-items";

const MODIFIER_KEYS = new Set(["Meta", "Control", "Alt", "Shift", "OS", "AltGraph", "CapsLock", "Dead"]);

/**
 * A key event as a hotkey in the format of `lib/hotkeys.ts`. Ctrl and Cmd are both `Mod`, so a recorded key works on
 * every platform. A key needs Mod or Alt, or it is a function key: anything else is just typing.
 */
export function hotkeyFromEvent(
    event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">,
): string | null {
    if (MODIFIER_KEYS.has(event.key)) {return null;}
    const mod = event.ctrlKey || event.metaKey;
    const isFunctionKey = /^F\d{1,2}$/u.test(event.key);
    if (!mod && !event.altKey && !isFunctionKey) {return null;}
    const key = event.key === " " ? "Space" : event.key.length === 1 ? event.key.toUpperCase() : event.key;
    return [mod ? "Mod" : null, event.altKey ? "Alt" : null, event.shiftKey ? "Shift" : null, key]
        .filter(Boolean)
        .join("+");
}

type Props = {
    value: string | null;
    label: string;
    onChange: (hotkey: string) => void;
};

/** A button that records the next shortcut you press. Escape cancels. */
export function KeyRecorder({ value, label, onChange }: Props): JSX.Element {
    const [recording, setRecording] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!recording) {return;}
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.isComposing) {return;}
            event.preventDefault();
            event.stopImmediatePropagation();
            if (event.key === "Escape") {
                setRecording(false);
                return;
            }
            const hotkey = hotkeyFromEvent(event);
            if (!hotkey) {return;}
            onChange(hotkey);
            setRecording(false);
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
    }, [recording, onChange]);

    return (
        <button
            ref={buttonRef}
            type="button"
            aria-label={label}
            aria-pressed={recording}
            onClick={() => setRecording((current) => !current)}
            onBlur={() => setRecording(false)}
            className={[
                "min-w-28 rounded border px-3 py-1.5 text-sm font-mono transition-colors motion-reduce:transition-none",
                "border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                recording ? "border-primary text-muted-foreground ring-2 ring-primary" : "hover:border-primary/60",
            ].join(" ")}
        >
            {recording ? "Press keys…" : value ? mapShortcutOS(value) : "None"}
        </button>
    );
}
