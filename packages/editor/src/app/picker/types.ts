import type { Note } from "@/store/note";
import type { NoteGroup } from "@/store/repositories/entities/note-group";
import type { NoteGroupMember } from "@/store/repositories/entities/note-group-member";
import type { Tab } from "@/store/repositories/entities/tab";
import type { TerminalSession } from "@/store/repositories/entities/terminal-session";
import type { CommandContext } from "@/app/keyboard/command-types";
import type { KeyOverrides } from "@/app/keyboard/key-bindings";
import type { NoteOpens } from "@/lib/note-opens";

import type { LineRange, LineSearchOptions } from "@/lib/line-search";
import type { NoteLineHit } from "@/lib/note-line-search";

import type { AIChat } from "@/store/repositories/electron/ai.repository";
import type { View } from "@/store/repositories/entities/view";
import type { TagGroup } from "@/lib/note-tags";
import type { WorkspaceFileStatus } from "@/lib/workspace-file-status";

export type PickerSourceId =
    | "notes"
    | "text"
    | "recent"
    | "tabs"
    | "commands"
    | "headings"
    | "links"
    | "tags"
    | "favorites"
    | "groups"
    | "views"
    | "templates"
    | "later"
    | "chats"
    | "workspaces"
    | "trash";

/** A list inside a list: the notes of a tag or of a group. */
export type PickerScope = { kind: "tag" | "group"; id: string; label: string };

/** Data that a source needs and that is not in the global store. It loads while the source shows. */
export type PickerData = {
    tags: ReadonlyArray<TagGroup>;
    trashed: ReadonlyArray<Note>;
    views: ReadonlyArray<View>;
    chats: ReadonlyArray<AIChat>;
    fileStatuses: Readonly<Record<string, WorkspaceFileStatus>>;
    /** False while the text of the listed notes is being read, which links and mentions need. */
    contentsReady: boolean;
    /** False until the data of the source is here. */
    loaded: boolean;
};

export const EMPTY_PICKER_DATA: PickerData = {
    tags: [],
    trashed: [],
    views: [],
    chats: [],
    fileStatuses: {},
    contentsReady: true,
    loaded: false,
};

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
    noteGroupMembers: ReadonlyArray<NoteGroupMember>;
    commandContext: CommandContext;
    chatTitles: ReadonlyMap<string, string>;
    scope: PickerScope | null;
    data: PickerData;
    terminalSessions: ReadonlyArray<TerminalSession>;
};

export type PickerRunOptions = {
    /** Ctrl/Cmd+Enter: open it next to the note that is open. */
    split: boolean;
};

/** Something to do with the selected item besides opening it. It has its own key, Alt and a letter. */
export type PickerAction = {
    id: string;
    label: string;
    /** `KeyboardEvent.code` of the letter, such as "KeyO". */
    code: string;
    /** How the key reads in the footer, such as "Alt+O". */
    key: string;
    run: () => void | Promise<void>;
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
    /** What else can be done with the item. When it has some, the footer lists these instead of the actions of a note. */
    actions?: Array<PickerAction>;
    /** Enter opens this list of the source instead of running the item. */
    enter?: PickerScope;
    /** Levels to indent the row, for lists that have a hierarchy. */
    indent?: number;
    /** The picker stays open after the item runs, and lists again. For lists that are worked through. */
    keepOpen?: boolean;
    /** A line of `note` to show in the preview. */
    previewLine?: number;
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
    /** What to say when the list is empty, if it is not just "Nothing matches.". */
    empty?: (query: string, env: PickerEnv) => string;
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
