import { isElectron } from "@/lib/is-electron";
import { globalDispatch } from "@/store/global.store";
import { SettingsService } from "@/store/settings";

/** Opens a workspace folder that was used before. Says why when the folder is gone, and forgets it. */
export async function openRecentWorkspace(directory: string): Promise<"opened" | "missing"> {
    if (!isElectron()) {return "missing";}
    if (!(await window.electronAPI.fs.recentWorkspaceExists(directory))) {
        const recent = SettingsService.load().recentWorkspaces.filter((workspace) => workspace !== directory);
        await SettingsService.save({ recentWorkspaces: recent });
        return "missing";
    }
    await globalDispatch.switchWorkspace(directory);
    return "opened";
}
