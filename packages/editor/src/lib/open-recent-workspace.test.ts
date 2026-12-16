import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    electron: true,
    exists: vi.fn<(directory: string) => Promise<boolean>>(),
    switchWorkspace: vi.fn(),
    save: vi.fn(),
    recent: ["/a", "/b"],
}));

vi.mock("@/lib/is-electron", () => ({ isElectron: () => mocks.electron }));
vi.mock("@/store/global.store", () => ({ globalDispatch: { switchWorkspace: mocks.switchWorkspace } }));
vi.mock("@/store/settings", () => ({
    SettingsService: { load: () => ({ recentWorkspaces: mocks.recent }), save: mocks.save },
}));

const { openRecentWorkspace } = await import("./open-recent-workspace");

describe("openRecentWorkspace", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.electron = true;
        Object.defineProperty(window, "electronAPI", {
            configurable: true,
            value: { fs: { recentWorkspaceExists: mocks.exists } },
        });
    });
    afterEach(() => Reflect.deleteProperty(window, "electronAPI"));

    it("switches to a folder that is still there", async () => {
        mocks.exists.mockResolvedValue(true);

        await expect(openRecentWorkspace("/a")).resolves.toBe("opened");

        expect(mocks.switchWorkspace).toHaveBeenCalledWith("/a");
        expect(mocks.save).not.toHaveBeenCalled();
    });

    it("forgets a folder that is gone and does not switch", async () => {
        mocks.exists.mockResolvedValue(false);

        await expect(openRecentWorkspace("/a")).resolves.toBe("missing");

        expect(mocks.switchWorkspace).not.toHaveBeenCalled();
        expect(mocks.save).toHaveBeenCalledWith({ recentWorkspaces: ["/b"] });
    });

    it("does nothing outside the desktop app", async () => {
        mocks.electron = false;

        await expect(openRecentWorkspace("/a")).resolves.toBe("missing");

        expect(mocks.exists).not.toHaveBeenCalled();
        expect(mocks.save).not.toHaveBeenCalled();
    });
});
