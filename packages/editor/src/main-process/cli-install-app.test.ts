// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const electron = vi.hoisted(() => ({
    app: {
        isPackaged: true,
        commandLine: { hasSwitch: vi.fn((_name: string) => false) },
        getPath: () => "/profile",
        getVersion: () => "2.0.0",
    },
}));
const refresh = vi.hoisted(() => vi.fn(async () => null));
vi.mock("electron", () => electron);
vi.mock("./cli-installer", () => ({ installCli: vi.fn(), refreshInstalledCli: refresh }));

import { refreshCliForApp } from "./cli-install-app";

beforeEach(() => {
    vi.clearAllMocks();
    electron.app.isPackaged = true;
    electron.app.commandLine.hasSwitch.mockReturnValue(false);
});

describe("refreshCliForApp", () => {
    it("refreshes the CLI of an installed app", () => {
        refreshCliForApp();

        expect(refresh).toHaveBeenCalledOnce();
    });

    it("leaves the user's CLI alone in a development build", () => {
        electron.app.isPackaged = false;

        refreshCliForApp();

        expect(refresh).not.toHaveBeenCalled();
    });

    it("leaves the user's CLI alone with a temporary profile", () => {
        electron.app.commandLine.hasSwitch.mockImplementation((name) => name === "user-data-dir");

        refreshCliForApp();

        expect(refresh).not.toHaveBeenCalled();
    });
});
