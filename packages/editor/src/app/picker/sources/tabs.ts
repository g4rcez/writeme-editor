import { getRouteForTab, isAiChatTab, isTerminalTab } from "@/lib/tab-target";
import { globalDispatch } from "@/store/global.store";
import type { Note } from "@/store/note";
import { openNote } from "../open-note";
import { fuzzyFilter } from "./fuzzy-filter";
import type { PickerEnv, PickerItem, PickerSource } from "../types";

function tabItem(tab: PickerEnv["tabs"][number], env: PickerEnv, notesById: ReadonlyMap<string, Note>): PickerItem {
    const { navigate } = env.commandContext;
    if (isTerminalTab(tab)) {
        const session = env.terminalSessions.find((item) => item.id === tab.noteId);
        return {
            id: tab.id,
            tag: "Terminal",
            title: session?.title?.trim() || "Terminal",
            run: async () => {
                await globalDispatch.addTerminalTab(tab.noteId);
                navigate(getRouteForTab(tab));
            },
        };
    }
    if (isAiChatTab(tab)) {
        return {
            id: tab.id,
            tag: "Chat",
            title: env.chatTitles.get(tab.noteId)?.trim() || "AI Chat",
            run: async () => {
                await globalDispatch.addAiChatTab(tab.noteId);
                navigate(getRouteForTab(tab));
            },
        };
    }
    const note = notesById.get(tab.noteId);
    return {
        note,
        id: tab.id,
        tag: "Tab",
        title: note?.title || "Untitled",
        run: () => openNote(tab.noteId, navigate),
    };
}

export const tabsSource: PickerSource = {
    id: "tabs",
    label: "Tabs",
    dialogName: "Open tabs",
    placeholder: "Switch to an open tab…",
    items(query, env) {
        const notesById = new Map(env.notes.map((note) => [note.id, note]));
        const items = [...env.tabs].sort((left, right) => left.order - right.order).map((tab) => tabItem(tab, env, notesById));
        return fuzzyFilter(items, query);
    },
};
