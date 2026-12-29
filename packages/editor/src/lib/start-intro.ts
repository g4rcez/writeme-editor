import { useSyncExternalStore } from "react";

const KEY = "writeme:start-intro-seen";
const EVENT = "writeme:start-intro-changed";

function read(): boolean {
    try {
        return localStorage.getItem(KEY) === "1";
    } catch {
        return false;
    }
}

function write(seen: boolean): void {
    try {
        if (seen) {localStorage.setItem(KEY, "1");}
        else {localStorage.removeItem(KEY);}
    } catch {
        // Without storage the introduction shows again next time, which is harmless.
    }
    window.dispatchEvent(new Event(EVENT));
}

const subscribe = (listener: () => void): (() => void) => {
    window.addEventListener(EVENT, listener);
    window.addEventListener("storage", listener);
    return () => {
        window.removeEventListener(EVENT, listener);
        window.removeEventListener("storage", listener);
    };
};

/** Whether the introduction on the start screen was dismissed. It shows once for each person. */
export const useIntroSeen = (): boolean => useSyncExternalStore(subscribe, read, () => true);

export const dismissIntro = (): void => write(true);

/** For the "Show the introduction" command. */
export const showIntroAgain = (): void => write(false);
