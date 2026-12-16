import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGlobalStore } from "@/store/global.store";
import DashboardPage from "./dashboard.page";

const mocks = vi.hoisted(() => ({
    electron: false,
    recent: [] as Array<string>,
    open: vi.fn(),
    openPicker: vi.fn(),
}));

vi.mock("@/store/global.store", () => ({ useGlobalStore: vi.fn() }));
vi.mock("@/lib/is-electron", () => ({ isElectron: () => mocks.electron }));
vi.mock("@/lib/note-contents", () => ({ useNoteContents: vi.fn() }));
vi.mock("@/app/picker/picker-store", () => ({ pickerDispatch: { open: mocks.openPicker } }));
vi.mock("@/store/settings", () => ({ SettingsService: { load: () => ({ recentWorkspaces: mocks.recent }) } }));
vi.mock("@/lib/open-recent-workspace", () => ({ openRecentWorkspace: mocks.open }));
vi.mock("@/app/picker/open-note", () => ({ openNote: vi.fn(), openTodayNote: vi.fn() }));
vi.mock("@/app/hooks/use-start-screen-keys", () => ({ useStartScreenKeys: vi.fn() }));
vi.mock("@/app/hooks/use-is-compact", () => ({ usePhoneShell: () => false }));
vi.mock("@/app/components/note-type-guide", () => ({ NoteTypeGuide: () => null }));

const renderWithDirectory = (directory: string | null): void => {
    vi.mocked(useGlobalStore).mockReturnValue([
        { notes: [], directory },
        { setCreateNoteDialog: vi.fn() },
    ] as unknown as ReturnType<typeof useGlobalStore>);
    render(
        <MemoryRouter>
            <DashboardPage />
        </MemoryRouter>,
    );
};

describe("DashboardPage workspace path", () => {
    beforeEach(() => {
        mocks.electron = false;
        mocks.recent = [];
        vi.clearAllMocks();
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "electronAPI");
    });

    it("says the notes are local when the app has no folder to show", () => {
        renderWithDirectory(null);

        expect(screen.getByLabelText("Current workspace")).toHaveTextContent("Local notes");
    });

    it("shows the workspace folder with ~ in place of the home folder", async () => {
        mocks.electron = true;
        Object.defineProperty(window, "electronAPI", {
            configurable: true,
            value: { env: { getHome: vi.fn().mockResolvedValue("/Users/ana") } },
        });

        renderWithDirectory("/Users/ana/Documents/notes");

        await waitFor(() => expect(screen.getByLabelText("Current workspace")).toHaveTextContent("~/Documents/notes"));
    });

    it("shows ~ when no folder is chosen yet", async () => {
        mocks.electron = true;
        Object.defineProperty(window, "electronAPI", {
            configurable: true,
            value: { env: { getHome: vi.fn().mockResolvedValue("/Users/ana") } },
        });

        renderWithDirectory(null);

        await waitFor(() => expect(screen.getByLabelText("Current workspace")).toHaveTextContent(/^~$/));
    });

    it("draws the Writeme mark as a decorative image", () => {
        renderWithDirectory(null);

        expect(document.querySelector("header svg[aria-hidden='true']")).not.toBeNull();
    });

    describe("recent workspaces", () => {
        beforeEach(() => {
            mocks.electron = true;
            Object.defineProperty(window, "electronAPI", {
                configurable: true,
                value: { env: { getHome: vi.fn().mockResolvedValue("/Users/ana") } },
            });
        });

        it("offers the other workspaces by folder name, without the one that is open", () => {
            mocks.recent = ["/Users/ana/work", "/Users/ana/notes", "/Users/ana/blog"];

            renderWithDirectory("/Users/ana/work");

            const row = screen.getByRole("navigation", { name: "Recent workspaces" });
            expect(row).toHaveTextContent("notes");
            expect(row).toHaveTextContent("blog");
            expect(row).not.toHaveTextContent("work");
        });

        it("opens a workspace with one click, and shows the list when its folder is gone", async () => {
            mocks.recent = ["/Users/ana/notes"];
            mocks.open.mockResolvedValueOnce("missing");

            renderWithDirectory(null);
            await userEvent.click(screen.getByRole("button", { name: "notes" }));

            expect(mocks.open).toHaveBeenCalledWith("/Users/ana/notes");
            expect(mocks.openPicker).toHaveBeenCalledWith("workspaces");
        });

        it("has no row when there is nothing to go back to, or outside the desktop app", () => {
            renderWithDirectory(null);
            expect(screen.queryByRole("navigation", { name: "Recent workspaces" })).not.toBeInTheDocument();
        });
    });
});
