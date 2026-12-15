import type { PickerSource, PickerSourceId } from "../types";
import { commandsSource } from "./commands";
import { notesSource } from "./notes";
import { recentSource } from "./recent";
import { tabsSource } from "./tabs";

export const PICKER_SOURCES: Readonly<Record<PickerSourceId, PickerSource>> = {
    notes: notesSource,
    recent: recentSource,
    tabs: tabsSource,
    commands: commandsSource,
};

export const PICKER_SOURCE_ORDER: ReadonlyArray<PickerSourceId> = ["notes", "recent", "tabs", "commands"];
