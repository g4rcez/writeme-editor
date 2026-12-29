import type { PickerSource, PickerSourceId } from "../types";
import { chatsSource } from "./chats";
import { commandsSource } from "./commands";
import { favoritesSource } from "./favorites";
import { groupsSource } from "./groups";
import { headingsSource } from "./headings";
import { linksSource } from "./links";
import { notesSource } from "./notes";
import { readLaterSource } from "./read-later";
import { recentSource } from "./recent";
import { tabsSource } from "./tabs";
import { tagsSource } from "./tags";
import { templatesSource } from "./templates";
import { textSource } from "./text";
import { trashSource } from "./trash";
import { viewsSource } from "./views";
import { workspacesSource } from "./workspaces";

export const PICKER_SOURCES: Readonly<Record<PickerSourceId, PickerSource>> = {
    notes: notesSource,
    text: textSource,
    recent: recentSource,
    tabs: tabsSource,
    commands: commandsSource,
    headings: headingsSource,
    links: linksSource,
    tags: tagsSource,
    favorites: favoritesSource,
    groups: groupsSource,
    views: viewsSource,
    templates: templatesSource,
    later: readLaterSource,
    chats: chatsSource,
    workspaces: workspacesSource,
    trash: trashSource,
};

/** The order that Alt+Left and Alt+Right go through. */
export const PICKER_SOURCE_ORDER: ReadonlyArray<PickerSourceId> = [
    "notes",
    "text",
    "recent",
    "tabs",
    "commands",
    "headings",
    "links",
    "tags",
    "favorites",
    "groups",
    "views",
    "templates",
    "later",
    "chats",
    "workspaces",
    "trash",
];

/** The lists that have a button. The others are reached by their key, by the commands, or with Alt+Left and Alt+Right. */
export const PICKER_TAB_SOURCES: ReadonlyArray<PickerSourceId> = ["notes", "text", "recent", "tabs", "commands"];
