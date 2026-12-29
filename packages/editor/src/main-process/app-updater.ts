import { app, autoUpdater, dialog, net, Notification, shell } from "electron";
import { updateElectronApp, UpdateSourceType } from "update-electron-app";

let updateNotification: Notification | null = null;

/**
 * A native alert opened without a parent window is modal to the whole app on macOS: until it is answered, no click or
 * key reaches any window. The downloaded update is announced with a notification instead. The update installs on the
 * next quit either way, and clicking the notification restarts into it now.
 */
export function announceDownloadedUpdate(version: string): void {
    updateNotification?.close();
    updateNotification = new Notification({
        title: "Writeme update ready",
        body: `${version} was downloaded. Click to restart and install it, or it installs when you quit.`,
    });
    updateNotification.on("click", () => autoUpdater.quitAndInstall());
    updateNotification.show();
}

export async function startAppUpdater(): Promise<void> {
    if (process.platform !== "linux") {
        updateElectronApp({
            updateSource: { type: UpdateSourceType.ElectronPublicUpdateService, repo: "g4rcez/writeme-editor" },
            updateInterval: "1 hour",
            notifyUser: true,
            onNotifyUser: ({ releaseName }) => announceDownloadedUpdate(releaseName ?? "A new version"),
        });
        return;
    }
    try {
        const response = await net.fetch("https://api.github.com/repos/g4rcez/writeme-editor/releases/latest");
        const release = (await response.json()) as { tag_name: string; html_url: string };
        const latest = release.tag_name.replace(/^v/, "");
        if (latest === app.getVersion()) {return;}
        const { response: button } = await dialog.showMessageBox({
            type: "info",
            title: "Update available",
            message: `A new version (${latest}) is available. You are running ${app.getVersion()}.`,
            buttons: ["Download", "Later"],
            defaultId: 0,
            cancelId: 1,
        });
        if (button === 0) {await shell.openExternal(release.html_url);}
    } catch (error) {
    }
}
