import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const electron = vi.hoisted(() => {
    const instances: Array<{ options: { title: string; body: string }; handlers: Map<string, () => void>; show: () => void; close: () => void }> = [];
    class Notification {
        handlers = new Map<string, () => void>();
        show = vi.fn();
        close = vi.fn();
        constructor(public options: { title: string; body: string }) {
            instances.push(this);
        }
        on(event: string, handler: () => void) {
            this.handlers.set(event, handler);
        }
    }
    return {
        instances,
        Notification,
        quitAndInstall: vi.fn(),
        showMessageBox: vi.fn(),
        updateElectronApp: vi.fn(),
    };
});

vi.mock("electron", () => ({
    app: { getVersion: () => "2.0.3" },
    autoUpdater: { quitAndInstall: electron.quitAndInstall },
    dialog: { showMessageBox: electron.showMessageBox },
    net: { fetch: vi.fn() },
    Notification: electron.Notification,
    shell: { openExternal: vi.fn() },
}));
vi.mock("update-electron-app", () => ({
    updateElectronApp: electron.updateElectronApp,
    UpdateSourceType: { ElectronPublicUpdateService: "public" },
}));

import { announceDownloadedUpdate, startAppUpdater } from "./app-updater";

describe("app updater", () => {
    beforeEach(() => {
        electron.instances.length = 0;
        vi.clearAllMocks();
        // Linux has no built-in updater, and only looks for a release to download.
        vi.stubGlobal("process", { ...process, platform: "darwin" });
    });
    afterEach(() => vi.unstubAllGlobals());

    it("announces a downloaded update with a notification, never a blocking dialog", async () => {
        await startAppUpdater();
        const options = electron.updateElectronApp.mock.calls[0]?.[0];
        options.onNotifyUser({ releaseName: "v2.28.0" });
        expect(electron.showMessageBox).not.toHaveBeenCalled();
        expect(electron.instances).toHaveLength(1);
        expect(electron.instances[0]?.options.body).toContain("v2.28.0");
        expect(electron.instances[0]?.show).toHaveBeenCalledOnce();
    });

    it("restarts into the update when the notification is clicked, and replaces an older one", () => {
        announceDownloadedUpdate("v1");
        announceDownloadedUpdate("v2");
        expect(electron.instances[0]?.close).toHaveBeenCalledOnce();
        electron.instances[1]?.handlers.get("click")?.();
        expect(electron.quitAndInstall).toHaveBeenCalledOnce();
    });
});
