import { isElectron } from "@/lib/is-electron";
import { tildaDir } from "@/lib/file-utils";
import { openRecentWorkspace } from "@/lib/open-recent-workspace";
import { otherWorkspaces, workspaceName } from "@/lib/recent-workspaces";
import { migrateWebOnlyNotesToDirectory } from "@/app/lib/open-directory-as-workspace";
import { globalDispatch, globalState } from "@/store/global.store";
import { SettingsService } from "@/store/settings";
import type { PickerItem, PickerSource } from "../types";
import { fuzzyFilter } from "./fuzzy-filter";
import { notifyDone, reportFailure } from "./notify";

const openFolder = async (): Promise<void> => {
    try {
        const path = await window.electronAPI.fs.chooseDirectory();
        if (!path) {return;}
        await migrateWebOnlyNotesToDirectory(path);
        await globalDispatch.switchWorkspace(path);
    } catch (error) {
        reportFailure(error, "Could not open the folder.");
    }
};

export const workspacesSource: PickerSource = {
    id: "workspaces",
    label: "Workspaces",
    dialogName: "Workspaces",
    placeholder: "Find a workspace…",
    empty: () => (isElectron() ? "No other workspace yet. Open a folder and it will be here next time." : "Workspaces are in the desktop app."),
    items(query, env) {
        if (!isElectron()) {return [];}
        const { homedir } = globalState();
        const browse: PickerItem = { id: "open-folder", title: "Open a folder…", tag: "Browse", run: openFolder };
        const items: Array<PickerItem> = otherWorkspaces(SettingsService.load().recentWorkspaces, env.directory).map(
            (directory) => ({
                id: `workspace:${directory}`,
                title: workspaceName(directory),
                subtitle: homedir ? tildaDir(homedir, directory) : directory,
                tag: "Folder",
                run: async () => {
                    try {
                        if ((await openRecentWorkspace(directory)) === "missing") {
                            notifyDone(`${directory} is not there any more.`, "danger");
                        }
                    } catch (error) {
                        reportFailure(error, "Could not open the workspace.");
                    }
                },
            }),
        );
        return [...fuzzyFilter([browse], query), ...fuzzyFilter(items, query)];
    },
};
