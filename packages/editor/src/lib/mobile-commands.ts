import type { CommandItemTypes } from "@g4rcez/components";
// oxlint-disable-next-line eslint/no-restricted-imports -- outside packages/editor/src, so @/ cannot reach it
import type { FeatureName } from "../../../../build/profiles.mts";
import { FEATURES } from "./build-features";
import { isMobile } from "./platform";

const COMMAND_FEATURES: Record<string, FeatureName> = {
    "New Terminal": "terminal",
    "AI Assistant": "ai",
    "Open chat": "ai",
    "New meeting note": "meetingNotes",
    "Install CLI": "cli",
    "[git] Commit & push": "git",
};

const DESKTOP_COMMANDS = new Set([
    "New Terminal",
    "AI Assistant",
    "Open chat",
    "New meeting note",
    "Print/Export current note",
    "Share content",
]);

/** Whether a build and a platform have the command with this title. */
export function isCommandTitleAvailable(title: string): boolean {
    const feature = COMMAND_FEATURES[title];
    if (feature && !FEATURES[feature]) {return false;}
    return !(isMobile() && DESKTOP_COMMANDS.has(title));
}

export function availableCommands(commands: Array<CommandItemTypes>): Array<CommandItemTypes> {
    return commands.flatMap((command): Array<CommandItemTypes> => {
        if (command.type === "group") {
            const items = availableCommands(command.items);
            return items.length ? [{ ...command, items }] : [];
        }
        if (typeof command.title !== "string") {return [command];}
        const feature = COMMAND_FEATURES[command.title];
        if (feature && !FEATURES[feature]) {return [];}
        return isMobile() && DESKTOP_COMMANDS.has(command.title) ? [] : [command];
    });
}
