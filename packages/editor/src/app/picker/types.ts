import type { Note } from "@/store/note";
import type { NoteGroup } from "@/store/repositories/entities/note-group";
import type { Tab } from "@/store/repositories/entities/tab";
import type { TerminalSession } from "@/store/repositories/entities/terminal-session";
import type { CommandContext } from "@/app/keyboard/command-types";
import type { KeyOverrides } from "@/app/keyboard/key-bindings";
import type { NoteOpens } from "@/lib/note-opens";

import type { LineRange, LineSearchOptions } from "@/lib/line-search";
import type { NoteLineHit } from "@/lib/note-line-search";

export type PickerSourceId = "notes" | "text" | "recent" | "tabs" | "commands";

/** Everything a source needs to list its items. Sources read it and never change it. */
export type PickerEnv = {
    now: number;
    floating: boolean;
    note: Note | null;
    opens: NoteOpens;
    notes: ReadonlyArray<Note>;
    tabs: ReadonlyArray<Tab>;
    templates: ReadonlyArray<Note>;
    directory: string | null;
    keyOverrides: KeyOverrides;
    noteGroups: ReadonlyArray<NoteGroup>;
    commandContext: CommandContext;
    chatTitles: ReadonlyMap<string, string>;
    terminalSessions: ReadonlyArray<TerminalSession>;
};

export type PickerRunOptions = {
    /** Ctrl/Cmd+Enter: open it next to the note that is open. */
    split: boolean;
};

export type PickerItem = {
    id: string;
    title: string;
    subtitle?: string;
    /** A word at the end of the row: the kind of item. */
    tag?: string;
    shortcut?: string;
    /** The note that the item opens. A note can be previewed, marked and changed. */
    note?: Note;
    /** A title above a group of items. It cannot be selected or opened. */
    header?: boolean;
    /** The line of a note that a text search found. */
    hit?: NoteLineHit;
    /** Letters of the title to highlight, when they are not found by matching the typed text. */
    highlight?: Array<LineRange>;
    run: (options: PickerRunOptions) => void | Promise<void>;
};

export type StreamStatus = "idle" | "searching" | "done" | "error";

export type StreamUpdate = {
    items: Array<PickerItem>;
    status: StreamStatus;
    /** Why a search failed, or what a finished search left out. */
    message?: string;
    /** How many lines the search found, and in how many notes. */
    summary?: { lines: number; notes: number };
};

export type PickerSource = {
    id: PickerSourceId;
    label: string;
    /** What assistive technology and tests call the dialog. */
    dialogName: string;
    placeholder: string;
    /** The items for what was typed. It must not throw. */
    items: (query: string, env: PickerEnv) => Array<PickerItem>;
    /**
     * A source that finds its items over time, such as a search of the text of notes. It publishes the whole list at each
     * step and must stop when `signal` aborts. The picker starts it again, after aborting, at every key.
     */
    stream?: (
        query: string,
        env: PickerEnv,
        options: LineSearchOptions,
        signal: AbortSignal,
        publish: (update: StreamUpdate) => void,
    ) => void;
};
