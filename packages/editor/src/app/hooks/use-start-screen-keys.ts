import { useEffect } from "react";
import { startKeyAction, type StartKeyAction, startKeysAreFree } from "@/lib/start-keys";

/**
 * Single keys on the start screen. They work only while nothing has focus and nothing is open on top of the page, so
 * they never take a letter that someone is typing, and a key sequence that is running has already consumed its keys.
 */
export function useStartScreenKeys(recentCount: number, run: (action: StartKeyAction) => void): void {
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent): void => {
            const action = startKeyAction(event, recentCount);
            if (!action || !startKeysAreFree()) {return;}
            event.preventDefault();
            run(action);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [recentCount, run]);
}
