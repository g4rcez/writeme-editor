import { useEffect, useRef } from "react";
import { registerHotkeys } from "@/lib/hotkeys";
import { availableAppCommands } from "./registry";
import { useCommandContext } from "./use-command-context";

/**
 * Registers the keys of every command, once. A key press runs the command with the context of the latest render, so a
 * command never acts on stale state.
 */
export function useCommandKeys(): void {
    const context = useCommandContext();
    const contextRef = useRef(context);
    contextRef.current = context;

    useEffect(
        () =>
            registerHotkeys(
                availableAppCommands().flatMap((command) =>
                    (command.shortcuts ?? []).map((hotkey) => ({
                        hotkey,
                        options: command.hotkey,
                        callback: (event: KeyboardEvent) => void command.run(contextRef.current, event),
                    })),
                ),
            ),
        [],
    );
}
