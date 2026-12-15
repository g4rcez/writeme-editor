import { useLayoutStore } from "@/app/contexts/layout-context";
import { isElectron } from "@/lib/is-electron";
import { isFloatingEditorWindow } from "@/lib/window-mode";
import { globalDispatch, globalState } from "@/store/global.store";
import { uiDispatch } from "@/store/ui.store";
import type { AppCommand } from "../command-types";

function showTemplates(navigate: (path: string) => void): void {
    if (isFloatingEditorWindow) {
        navigate("/settings/templates");
        return;
    }
    useLayoutStore.dispatchers.setActivity("templates");
    uiDispatch.setSidebarOpen(true);
}

export const NAVIGATION_COMMANDS: ReadonlyArray<AppCommand> = [
    {
        id: "nav.home",
        title: "Home",
        description: "Go to the start page.",
        group: "Navigate",
        sequence: "g h",
        run: ({ navigate }) => navigate("/"),
    },
    {
        id: "nav.today",
        title: "Today",
        description: "Open today's page.",
        group: "Navigate",
        sequence: "g t",
        run: ({ navigate }) => navigate("/today"),
    },
    {
        id: "nav.tasks",
        title: "Open tasks",
        description: "Open the tasks of all notes.",
        group: "Navigate",
        sequence: "g o",
        run: ({ navigate }) => navigate("/tasks"),
    },
    {
        id: "nav.reading-list",
        title: "Read it later",
        description: "Open the reading list.",
        group: "Navigate",
        sequence: "g r",
        run: ({ navigate }) => navigate("/read-it-later"),
    },
    {
        id: "templates.manage",
        title: "Templates",
        description: "Manage your note templates.",
        group: "Navigate",
        sequence: "f p",
        run: ({ navigate }) => showTemplates(navigate),
    },
    {
        id: "calendar.open",
        title: "Calendar",
        description: "Open the calendar.",
        group: "Navigate",
        sequence: "g c",
        run: ({ navigate }) => navigate("/calendar"),
    },
    {
        id: "views.open",
        title: "Views",
        description: "Open your saved views.",
        group: "Navigate",
        sequence: "f v",
        run: ({ navigate }) => navigate("/views"),
    },
    {
        id: "workspace.folder",
        title: "Folder workspace",
        description: "Choose the folder that holds your notes.",
        group: "Navigate",
        available: isElectron,
        run: ({ navigate }) => navigate("/folder"),
    },
    {
        id: "workspace.migrate",
        title: "Migrate data",
        description: "Move notes between storage locations.",
        group: "Navigate",
        run: ({ navigate }) => navigate("/migrate"),
    },
    {
        id: "groups.manage",
        title: "Manage groups",
        description: "Manage your note groups.",
        group: "Note Groups",
        sequence: "f o",
        run: ({ navigate }) => navigate("/groups"),
    },
    {
        id: "groups.add-note",
        title: "Add current note to group",
        description: "Add the current note to a group.",
        group: "Note Groups",
        afterPaletteCloses: true,
        when: () => globalState().note !== null,
        run: () => globalDispatch.setAddToGroupDialog(true),
    },
    {
        id: "about.project",
        title: "About the project",
        description: "Open the project page.",
        group: "About",
        run: ({ navigate }) => navigate("/about"),
    },
    {
        id: "about.examples",
        title: "Examples",
        description: "Open the examples.",
        group: "About",
        run: ({ navigate }) => navigate("/examples"),
    },
    {
        id: "about.shortcuts",
        title: "Shortcut/Help menu",
        description: "Show all shortcuts and commands.",
        group: "About",
        sequence: "?",
        run: () => globalDispatch.help(true),
    },
    {
        id: "settings.open",
        title: "Settings",
        description: "Open the settings page.",
        group: "About",
        sequence: "g s",
        shortcuts: ["Mod+,"],
        run: ({ navigate }) => navigate("/settings"),
    },
];
