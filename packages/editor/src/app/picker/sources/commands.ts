import { isCommandTitleAvailable } from "@/lib/mobile-commands";
import type { AppCommand, CommandGroup } from "@/app/keyboard/command-types";
import { effectiveShortcuts } from "@/app/keyboard/key-bindings";
import { commandTitle, paletteCommands } from "@/app/keyboard/registry";
import { mapShortcutOS } from "@/app/elements/shortcut-items";
import { globalDispatch } from "@/store/global.store";
import { fuzzyFilter } from "./fuzzy-filter";
import type { PickerEnv, PickerItem, PickerSource } from "../types";

const GROUPS: ReadonlyArray<CommandGroup> = [
    "Notes",
    "Splits",
    "Templates",
    "Note Groups",
    "Git",
    "Installers",
    "Actions",
    "Navigate",
    "About",
];

/** The palette ran a command a moment after it closed, so a dialog that the command opens can take focus. */
const DIALOG_DELAY_MS = 50;

function commandItem(command: AppCommand, env: PickerEnv): PickerItem {
    const shortcut = effectiveShortcuts(command, env.keyOverrides)[0] ?? command.displayShortcut;
    return {
        id: command.id,
        title: commandTitle(command),
        tag: command.group,
        shortcut: shortcut ? mapShortcutOS(shortcut) : undefined,
        run: () => {
            if (command.afterPaletteCloses) {
                setTimeout(() => void command.run(env.commandContext), DIALOG_DELAY_MS);
                return;
            }
            return command.run(env.commandContext);
        },
    };
}

function templateItems(env: PickerEnv): Array<PickerItem> {
    return env.templates.map((template) => ({
        id: `template:${template.id}`,
        title: `Template: ${template.title}`,
        tag: "Templates",
        run: () => {
            setTimeout(() => {
                globalDispatch.setCreateNoteDialog({ isOpen: true, type: "note", templateId: template.id });
            }, DIALOG_DELAY_MS);
        },
    }));
}

function noteGroupItems(env: PickerEnv): Array<PickerItem> {
    return env.noteGroups.map((group) => ({
        id: `group:${group.id}`,
        title: `Group: ${group.title}`,
        tag: "Note Groups",
        run: () => env.commandContext.navigate(`/groups/${group.id}`),
    }));
}

export function listCommands(env: PickerEnv): Array<PickerItem> {
    const fromRegistry = GROUPS.flatMap((group) => paletteCommands(group, env.commandContext)).map((command) =>
        commandItem(command, env),
    );
    return [...fromRegistry, ...templateItems(env), ...noteGroupItems(env)].filter((item) =>
        isCommandTitleAvailable(item.title),
    );
}

export const commandsSource: PickerSource = {
    id: "commands",
    label: "Commands",
    dialogName: "Command palette",
    placeholder: "Run a command…",
    items(query, env) {
        return fuzzyFilter(listCommands(env), query);
    },
};
