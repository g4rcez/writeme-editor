import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGlobalStore } from "@/store/global.store";
import DashboardPage from "./dashboard.page";

const mocks = vi.hoisted(() => ({ electron: false }));

vi.mock("@/store/global.store", () => ({ useGlobalStore: vi.fn() }));
vi.mock("@/lib/is-electron", () => ({ isElectron: () => mocks.electron }));
vi.mock("@/lib/note-contents", () => ({ useNoteContents: vi.fn() }));
vi.mock("@/app/picker/picker-store", () => ({ pickerDispatch: { open: vi.fn() } }));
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
});
