import type { NavigateFunction } from "react-router-dom";
import type { TabNavigationShortcut } from "@/lib/keyboard-shortcuts";
import type { TabCycleDirection } from "@/lib/tab-cycling";

export type CommandGroup =
    | "Notes"
    | "Splits"
    | "Templates"
    | "Note Groups"
    | "Git"
    | "Installers"
    | "Actions"
    | "Navigate"
    | "About";

export type TabActions = {
    cycle: (direction: TabCycleDirection) => void;
    select: (shortcut: TabNavigationShortcut) => void;
    closeCurrent: () => Promise<void>;
    closeAll: () => void;
};

/** What a command needs from the React tree. Everything else it reads from the stores when it runs. */
export type CommandContext = {
    navigate: NavigateFunction;
    location: { pathname: string; search: string };
    tabs: TabActions;
};

export type HotkeyBehavior = {
    preventDefault?: boolean;
    stopPropagation?: boolean;
    /** Leave the key to the focused editor when it already handled it. */
    yieldWhenHandled?: boolean;
};

export type AppCommand = {
    /** Stable. Settings and mappings refer to it. */
    id: string;
    title: string;
    /** Shown in the shortcut reference. */
    description: string;
    group: CommandGroup;
    keywords?: ReadonlyArray<string>;
    /** Hotkeys in the format of `lib/hotkeys.ts`, such as `Mod+Shift+P`. */
    shortcuts?: ReadonlyArray<string>;
    /** Keys after the sequence chord, such as `f r`. Not active before K02. */
    sequence?: string;
    /** Shown beside the title in the palette when the key is handled elsewhere, like the desktop-wide shortcuts. */
    displayShortcut?: string;
    hotkey?: HotkeyBehavior;
    /** Not offered in the command palette. */
    hidden?: boolean;
    /** The palette closes first and runs the command after a short delay, so a dialog can take focus. */
    afterPaletteCloses?: boolean;
    /** True when the platform or build has this command. Evaluated once, never changes in a session. */
    available?: () => boolean;
    /** True when the command makes sense right now. */
    when?: (context: CommandContext) => boolean;
    /** Replaces `title` when the title depends on state. */
    dynamicTitle?: () => string;
    run: (context: CommandContext, event?: KeyboardEvent) => void | Promise<void>;
};
