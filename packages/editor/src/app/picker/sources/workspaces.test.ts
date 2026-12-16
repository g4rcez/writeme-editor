import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PickerEnv } from "../types";

const mocks = vi.hoisted(() => ({
    electron: true,
    recent: [] as Array<string>,
    open: vi.fn(),
}));

vi.mock("@/lib/is-electron", () => ({ isElectron: () => mocks.electron }));
vi.mock("@/store/settings", () => ({ SettingsService: { load: () => ({ recentWorkspaces: mocks.recent }) } }));
vi.mock("@/store/global.store", () => ({
    globalDispatch: { switchWorkspace: vi.fn() },
    globalState: () => ({ homedir: "/Users/ana" }),
}));
vi.mock("@/lib/open-recent-workspace", () => ({ openRecentWorkspace: mocks.open }));
vi.mock("@/app/lib/open-directory-as-workspace", () => ({ migrateWebOnlyNotesToDirectory: vi.fn() }));
vi.mock("./notify", () => ({ notifyDone: vi.fn(), reportFailure: vi.fn() }));

const { workspacesSource } = await import("./workspaces");
const { notifyDone } = await import("./notify");

const env = (directory: string | null): PickerEnv => ({ directory }) as PickerEnv;

describe("workspaces source", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.electron = true;
        mocks.recent = ["/Users/ana/work", "/Users/ana/notes"];
    });

    it("lists the other folders, named by folder with the path under ~, after a way to open another one", () => {
        const items = workspacesSource.items("", env("/Users/ana/work"));

        expect(items.map((item) => item.title)).toEqual(["Open a folder…", "notes"]);
        expect(items[1]?.subtitle).toBe("~/notes");
    });

    it("filters by what was typed", () => {
        mocks.recent = ["/Users/ana/work", "/Users/ana/notes", "/Users/ana/blog"];

        const titles = workspacesSource.items("blo", env(null)).map((item) => item.title);

        expect(titles).toEqual(["blog"]);
    });

    it("opens the folder, and says so when it is not there any more", async () => {
        mocks.open.mockResolvedValueOnce("missing");
        const item = workspacesSource.items("", env(null)).find((entry) => entry.id === "workspace:/Users/ana/notes");

        await item?.run({ split: false });

        expect(mocks.open).toHaveBeenCalledWith("/Users/ana/notes");
        expect(notifyDone).toHaveBeenCalledWith("/Users/ana/notes is not there any more.", "danger");
    });

    it("has no items outside the desktop app", () => {
        mocks.electron = false;

        expect(workspacesSource.items("", env(null))).toEqual([]);
    });
});
