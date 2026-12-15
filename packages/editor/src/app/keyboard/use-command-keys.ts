import { useEffect, useRef } from "react";
import { registerHotkeys } from "@/lib/hotkeys";
import { effectiveShortcuts } from "./key-bindings";
import { availableAppCommands } from "./registry";
import { useCommandContext } from "./use-command-context";
import { useKeyOverrides } from "./use-key-settings";

/**
 * Registers the keys of every command, again when the user changes a key. A key press runs the command with the
 * context of the latest render, so a command never acts on stale state.
 */
export function useCommandKeys(): void {
    const context = useCommandContext();
    const contextRef = useRef(context);
    contextRef.current = context;
    const overrides = useKeyOverrides();

    useEffect(
        () =>
            registerHotkeys(
                availableAppCommands().flatMap((command) =>
                    effectiveShortcuts(command, overrides).map((hotkey) => ({
                        hotkey,
                        options: command.hotkey,
                        callback: (event: KeyboardEvent) => void command.run(contextRef.current, event),
                    })),
                ),
            ),
        [overrides],
    );
}
