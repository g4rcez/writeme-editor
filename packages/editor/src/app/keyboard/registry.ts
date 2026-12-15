import type { AppCommand, CommandContext, CommandGroup } from "./command-types";
import { APP_COMMANDS } from "./commands/app";
import { NAVIGATION_COMMANDS } from "./commands/navigation";
import { NOTE_COMMANDS } from "./commands/notes";

/** Every action of the app. Add one here and the palette, the shortcuts and the help list all have it. */
export const ALL_COMMANDS: ReadonlyArray<AppCommand> = [...NOTE_COMMANDS, ...APP_COMMANDS, ...NAVIGATION_COMMANDS];

export const isCommandAvailable = (command: AppCommand): boolean => command.available?.() ?? true;

/** The commands that exist in this build and on this platform. */
export const availableAppCommands = (): Array<AppCommand> => ALL_COMMANDS.filter(isCommandAvailable);

export const commandTitle = (command: AppCommand): string => command.dynamicTitle?.() ?? command.title;

export const findCommand = (id: string): AppCommand | undefined => ALL_COMMANDS.find((command) => command.id === id);

/** The commands of a palette group that make sense now. */
export function paletteCommands(group: CommandGroup, context: CommandContext): Array<AppCommand> {
    return ALL_COMMANDS.filter(
        (command) =>
            command.group === group &&
            !command.hidden &&
            isCommandAvailable(command) &&
            (command.when?.(context) ?? true),
    );
}
