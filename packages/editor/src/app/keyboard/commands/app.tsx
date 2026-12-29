import { uuid } from "@g4rcez/components";
import { editorSearchGlobalRef } from "@/app/editor-global-ref";
import { notificationRef } from "@/app/notification-ref";
import { migrateWebOnlyNotesToDirectory } from "@/app/lib/open-directory-as-workspace";
import { createStandaloneNote } from "@/lib/file-utils";
import { isElectron } from "@/lib/is-electron";
import { getTabNavigationHotkey } from "@/lib/keyboard-shortcuts";
import { supportsAI } from "@/lib/platform";
import { takeRecentlyClosedTab } from "@/lib/recently-closed-tabs";
import { getRouteForTab, isAiChatTab, isTerminalTab } from "@/lib/tab-target";
import { pickerDispatch } from "@/app/picker/picker-store";
import { globalDispatch, globalState } from "@/store/global.store";
import { Note } from "@/store/note";
import { repositories } from "@/store/repositories";
import { SettingsService } from "@/store/settings";
import { uiDispatch } from "@/store/ui.store";
import { isFloatingEditorWindow } from "@/lib/window-mode";
import type { AppCommand } from "../command-types";

const TAB_NUMBER_COMMANDS: ReadonlyArray<AppCommand> = Array.from({ length: 9 }, (_, index): AppCommand => {
    const last = index === 8;
    return {
        id: last ? "tabs.go-last" : `tabs.go-${index + 1}`,
        title: last ? "Go to last tab" : `Go to tab ${index + 1}`,
        description: last
            ? "Switch directly to the last open tab."
            : `Switch directly to open tab ${index + 1}.`,
        group: "Actions",
        hidden: true,
        shortcuts: [getTabNavigationHotkey(index + 1, isElectron())],
        hotkey: { stopPropagation: true },
        run: ({ tabs }) => tabs.select(last ? { type: "last" } : { type: "index", index }),
    };
});

async function openFileOrDirectory(navigate: (path: string) => void): Promise<void> {
    const result = await window.electronAPI.fs.openFileOrDirectory();
    if (!result) {return;}
    if (result.isDirectory) {
        await migrateWebOnlyNotesToDirectory(result.path);
        await globalDispatch.switchWorkspace(result.path);
        return;
    }
    const file = await window.electronAPI.fs.readFile(result.path);
    if (!file.success) {return;}
    if (result.path.endsWith(".json")) {
        try {
            JSON.parse(file.content); // Validate
            const note = Note.new(
                result.path.split(/[/\\]/).pop()?.replace(".json", "") || "JSON Inspection",
                file.content,
                "json" as any,
            );
            note.filePath = result.path;
            await repositories.notes.save(note);
            globalDispatch.notes(await repositories.notes.list());
            globalDispatch.setNote(note);
            navigate(`/note/${note.id}`);
        } catch (error) {
            console.error("Invalid JSON file:", error);
        }
        return;
    }
    const note = Note.parse(createStandaloneNote(result.path, file.content));
    await repositories.notes.save(note);
    globalDispatch.setNote(note);
}

async function createAiChat(navigate: (path: string) => void): Promise<void> {
    if (!supportsAI()) {return;}
    const { createWorkspaceAiChat } = await import("@/app/ai/create-ai-chat");
    const chat = await createWorkspaceAiChat(globalState().directory);
    await globalDispatch.addAiChatTab(chat.id);
    navigate(`/chat?chatId=${encodeURIComponent(chat.id)}`);
}

export const APP_COMMANDS: ReadonlyArray<AppCommand> = [
    {
        id: "palette.open",
        title: "Commander",
        description: "Open the command palette.",
        group: "Actions",
        sequence: "p",
        hidden: true,
        shortcuts: ["Mod+Shift+P"],
        run: () => pickerDispatch.toggle("commands"),
    },
    {
        id: "notes.find",
        title: "Open note",
        description: "Search for a note and open it.",
        group: "Actions",
        sequence: "f f",
        shortcuts: ["Mod+K"],
        // The floating editor has no notes list, so its Mod+K has always opened the commands.
        run: () => pickerDispatch.toggle(isFloatingEditorWindow ? "commands" : "notes"),
    },
    {
        id: "notes.search-text",
        title: "Search text in notes",
        description: "Search the text of all notes and jump to the matching line.",
        group: "Actions",
        shortcuts: ["Mod+Shift+F"],
        sequence: "f g",
        available: () => !isFloatingEditorWindow,
        run: () => pickerDispatch.toggle("text"),
    },
    {
        id: "notes.recent",
        title: "Recent notes",
        description: "Open one of the notes you opened or changed last.",
        group: "Actions",
        sequence: "f r",
        run: () => pickerDispatch.toggle("recent"),
    },
    {
        id: "notes.headings",
        title: "Headings of this note",
        description: "Jump to a heading of the open note.",
        group: "Actions",
        sequence: "f h",
        when: () => globalState().note !== null,
        run: () => pickerDispatch.toggle("headings"),
    },
    {
        id: "notes.links",
        title: "Links and backlinks",
        description: "Links, backlinks, file references and mentions of the open note.",
        group: "Actions",
        sequence: "f l",
        when: () => globalState().note !== null,
        run: () => pickerDispatch.toggle("links"),
    },
    {
        id: "tags.pick",
        title: "Tags",
        description: "Find a tag, then the notes that have it.",
        group: "Actions",
        sequence: "f t",
        run: () => pickerDispatch.toggle("tags"),
    },
    {
        id: "favorites.pick",
        title: "Favorites",
        description: "Open a favorite note.",
        group: "Actions",
        sequence: "f s",
        run: () => pickerDispatch.toggle("favorites"),
    },
    {
        id: "groups.pick",
        title: "Groups",
        description: "Find a group, then its notes.",
        group: "Actions",
        sequence: "f o",
        run: () => pickerDispatch.toggle("groups"),
    },
    {
        id: "views.pick",
        title: "Saved Views",
        description: "Open one of your Views.",
        group: "Actions",
        sequence: "f v",
        run: () => pickerDispatch.toggle("views"),
    },
    {
        id: "templates.pick",
        title: "Templates",
        description: "Create a note from a template.",
        group: "Actions",
        sequence: "f p",
        run: () => pickerDispatch.toggle("templates"),
    },
    {
        id: "later.pick",
        title: "Saved to read later",
        description: "Open something you saved to read later.",
        group: "Actions",
        run: () => pickerDispatch.toggle("later"),
    },
    {
        id: "chats.pick",
        title: "AI chats",
        description: "Open a chat, or start one.",
        group: "Actions",
        sequence: "f a",
        available: supportsAI,
        run: () => pickerDispatch.toggle("chats"),
    },
    {
        id: "workspaces.pick",
        title: "Open a recent workspace",
        description: "Switch to a folder that you used before, or open another one.",
        group: "Actions",
        sequence: "f w",
        available: isElectron,
        run: () => pickerDispatch.toggle("workspaces"),
    },
    {
        id: "trash.pick",
        title: "Trash",
        description: "Restore a note from the Trash.",
        group: "Actions",
        sequence: "f x",
        run: () => pickerDispatch.toggle("trash"),
    },
    {
        id: "picker.resume",
        title: "Resume last search",
        description: "Open the picker again, with the search you left.",
        group: "Actions",
        sequence: "f .",
        run: () => pickerDispatch.resume(),
    },
    {
        id: "notes.all",
        title: "All notes",
        description: "Open the list of all notes.",
        group: "Actions",
        sequence: "g n",
        run: ({ navigate }) => navigate("/notes"),
    },
    {
        id: "tabs.open",
        title: "Open Tabs",
        description: "Search and switch between open tabs.",
        group: "Actions",
        sequence: "f b",
        shortcuts: ["Mod+T"],
        run: () => pickerDispatch.toggle("tabs"),
    },
    {
        id: "tabs.restore",
        title: "Restore Closed Tab",
        description: "Reopen the tab you closed last.",
        group: "Actions",
        sequence: "b r",
        shortcuts: ["Mod+Shift+T"],
        run: async ({ navigate }) => {
            const tab = takeRecentlyClosedTab();
            if (!tab) {return;}
            if (isAiChatTab(tab)) {await globalDispatch.addAiChatTab(tab.noteId);}
            else if (isTerminalTab(tab)) {await globalDispatch.addTerminalTab(tab.noteId);}
            else {await globalDispatch.selectNoteById(tab.noteId);}
            navigate(getRouteForTab(tab));
        },
    },
    {
        id: "tabs.next",
        title: "Next tab",
        description: "Move to the next open tab.",
        group: "Actions",
        sequence: "b n",
        hidden: true,
        shortcuts: ["Ctrl+Tab"],
        hotkey: { stopPropagation: true },
        run: ({ tabs }) => tabs.cycle("forward"),
    },
    {
        id: "tabs.previous",
        title: "Previous tab",
        description: "Move to the previous open tab.",
        group: "Actions",
        sequence: "b p",
        hidden: true,
        shortcuts: ["Ctrl+Shift+Tab"],
        hotkey: { stopPropagation: true },
        run: ({ tabs }) => tabs.cycle("backward"),
    },
    ...TAB_NUMBER_COMMANDS,
    {
        id: "tabs.close",
        title: "Close current tab",
        description: "Close the active tab or hide the app.",
        group: "Actions",
        sequence: "b d",
        hidden: true,
        shortcuts: ["Mod+W"],
        hotkey: { stopPropagation: true },
        run: ({ tabs }) => tabs.closeCurrent(),
    },
    {
        id: "tabs.close-all",
        title: "Close all tabs",
        description: "Close every open tab.",
        group: "Actions",
        sequence: "b a",
        run: ({ tabs }) => tabs.closeAll(),
    },
    {
        id: "terminal.new",
        title: "New Terminal",
        description: "Open a terminal in a new tab.",
        group: "Actions",
        sequence: "n c",
        run: async ({ navigate }) => {
            const sessionId = uuid();
            await globalDispatch.addTerminalTab(sessionId);
            navigate(`/terminal/${encodeURIComponent(sessionId)}`);
        },
    },
    {
        id: "ai.assistant",
        title: "AI Assistant",
        description: "Open the AI assistant drawer.",
        group: "Actions",
        shortcuts: ["Mod+Shift+A"],
        available: supportsAI,
        run: () => globalDispatch.setAiDrawer({ isOpen: true, chatId: null }),
    },
    {
        id: "ai.open-chat",
        title: "Open chat",
        description: "Open the AI assistant drawer for the current note.",
        group: "Actions",
        when: () => globalState().note !== null,
        run: () => globalDispatch.setAiDrawer({ isOpen: true, chatId: null }),
    },
    {
        id: "ai.new-chat",
        title: "New AI chat",
        description: "Create and open a new workspace AI chat.",
        group: "Actions",
        sequence: "n a",
        shortcuts: ["Mod+Shift+N"],
        hotkey: { stopPropagation: true },
        available: supportsAI,
        run: ({ navigate }) => createAiChat(navigate),
    },
    {
        id: "theme.toggle",
        title: "Dark Mode",
        description: "Switch between the light and dark themes.",
        group: "Actions",
        shortcuts: ["Mod+Shift+M"],
        dynamicTitle: () => (globalState().theme === "dark" ? "Light Mode" : "Dark Mode"),
        run: () => {
            document.documentElement.classList.toggle("dark");
            globalDispatch.theme((previous) => (previous === "dark" ? "light" : "dark"));
        },
    },
    {
        id: "app.reload",
        title: "Reload",
        description: "Reload the current app window.",
        group: "Actions",
        shortcuts: ["Mod+R"],
        run: () => window.location.reload(),
    },
    {
        id: "files.browse",
        title: "Browse files",
        description: "Open the workspace file browser.",
        group: "Actions",
        shortcuts: ["Mod+Shift+E"],
        available: isElectron,
        run: () => globalDispatch.directoryBrowserDialog(true),
    },
    {
        id: "files.open",
        title: "Open...",
        description: "Open a file or folder from disk.",
        group: "Actions",
        shortcuts: ["Mod+O"],
        available: isElectron,
        run: ({ navigate }) => openFileOrDirectory(navigate),
    },
    {
        id: "view.find-in-note",
        title: "Find in current note",
        description: "Open find and replace for the active note.",
        group: "Actions",
        hidden: true,
        shortcuts: ["Mod+F"],
        run: (_, event) => {
            if (!editorSearchGlobalRef.current) {return;}
            event?.preventDefault();
            uiDispatch.toggleFindReplace();
        },
    },
    {
        id: "view.toggle-explorer",
        title: "Show or hide the sidebar",
        description: "Show or hide the sidebar with the pages and the files.",
        group: "Actions",
        sequence: "e",
        shortcuts: ["Mod+B"],
        // The editor uses this key for bold text.
        hotkey: { yieldWhenHandled: true },
        run: () => uiDispatch.toggleExplorer(),
    },
    {
        id: "install.cli",
        title: "Install CLI",
        description: "Install the command line tool.",
        group: "Installers",
        available: isElectron,
        run: async () => {
            notificationRef.current?.(<span>Downloading the CLI…</span>, {
                theme: "info",
                closable: true,
                timeout: 4000,
            });
            const result = await window.electronAPI.app.installCli();
            if (result.success) {
                notificationRef.current?.(<span>CLI installed at {result.installPath}</span>, {
                    theme: "success",
                    closable: true,
                    timeout: 4000,
                });
            } else {
                notificationRef.current?.(<span>Failed to install CLI: {result.error}</span>, {
                    theme: "danger",
                    closable: true,
                    timeout: 6000,
                });
            }
        },
    },
    {
        id: "git.commit-push",
        title: "[git] Commit & push",
        description: "Commit and push the changes of the workspace.",
        group: "Git",
        afterPaletteCloses: true,
        available: isElectron,
        when: () => SettingsService.load().directory !== null,
        run: () => uiDispatch.openGitDialog(),
    },
];
