import { act, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Tab } from "@/store/repositories/entities/tab";
import { clearRecentlyClosedTabs, rememberClosedTab, takeRecentlyClosedTab } from "@/lib/recently-closed-tabs";
import { AI_CHAT_TAB_TYPE, TERMINAL_TAB_TYPE } from "@/lib/tab-target";
import type { CommandContext } from "./command-types";
import { sequenceEntries, validateSequence } from "./key-bindings";

const mocks = vi.hoisted(() => ({
    openFileOrDirectory: vi.fn(),
    migrateNotes: vi.fn(),
    toggleSidebar: vi.fn(),
    supportsAI: vi.fn(() => true),
    dispatch: {
        directoryBrowserDialog: vi.fn(),
        setAiDrawer: vi.fn(),
        switchWorkspace: vi.fn(),
        theme: vi.fn(),
        addAiChatTab: vi.fn(),
        addTerminalTab: vi.fn(),
        selectNoteById: vi.fn(),
    },
}));

vi.mock("@/store/global.store", () => ({
    globalDispatch: mocks.dispatch,
    globalState: () => ({ theme: "dark", note: null, notes: [], directory: null }),
    useGlobalStore: () => [{ tabs: [], activeTabId: null, terminalSessions: [] }, mocks.dispatch],
}));
vi.mock("@/store/ui.store", () => ({
    uiDispatch: { toggleSidebar: mocks.toggleSidebar, toggleFocusMode: vi.fn() },
}));
vi.mock("@/lib/is-electron", () => ({ isElectron: vi.fn(() => true) }));
vi.mock("@/lib/platform", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/platform")>()),
    supportsAI: mocks.supportsAI,
}));
vi.mock("@/app/lib/open-directory-as-workspace", () => ({
    migrateWebOnlyNotesToDirectory: mocks.migrateNotes,
}));

const { ALL_COMMANDS, availableAppCommands, commandTitle, findCommand } = await import("./registry");
const { useCommandKeys } = await import("./use-command-keys");
const { pickerDispatch, usePickerStore } = await import("@/app/picker/picker-store");

const context = (navigate = vi.fn()): CommandContext => ({
    navigate,
    location: { pathname: "/", search: "" },
    tabs: { cycle: vi.fn(), select: vi.fn(), closeCurrent: vi.fn(), closeAll: vi.fn() },
});

const press = (init: KeyboardEventInit & { key: string }): KeyboardEvent => {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    window.dispatchEvent(event);
    return event;
};

describe("command registry", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        clearRecentlyClosedTabs();
        mocks.supportsAI.mockReturnValue(true);
        mocks.openFileOrDirectory.mockResolvedValue({ path: "/workspace", isDirectory: true });
        mocks.migrateNotes.mockResolvedValue(undefined);
        Object.defineProperty(window, "electronAPI", {
            configurable: true,
            value: { fs: { openFileOrDirectory: mocks.openFileOrDirectory } },
        });
    });

    it("gives every command a unique id and a description", () => {
        const ids = ALL_COMMANDS.map((command) => command.id);

        expect(new Set(ids).size).toBe(ids.length);
        for (const command of ALL_COMMANDS) {
            expect(command.description, command.id).not.toBe("");
            expect(command.title, command.id).not.toBe("");
        }
    });

    it("never gives the same key to two commands", () => {
        const owners = new Map<string, string>();
        for (const command of ALL_COMMANDS) {
            for (const shortcut of command.shortcuts ?? []) {
                const key = shortcut.toLowerCase();
                expect(owners.get(key), `${shortcut} of ${command.id}`).toBeUndefined();
                owners.set(key, command.id);
            }
        }
    });

    it("gives key sequences that can be typed and that never start another", () => {
        const entries = sequenceEntries(ALL_COMMANDS, {});

        expect(entries.length).toBeGreaterThan(20);
        for (const entry of entries) {
            expect(validateSequence(entry.keys.join(" ")), entry.commandId).toBeNull();
        }
        for (const entry of entries) {
            for (const other of entries) {
                if (entry === other) {continue;}
                const startsOther = entry.keys.length <= other.keys.length && entry.keys.every((key, index) => key === other.keys[index]);
                expect(startsOther, `${entry.commandId} (${entry.keys.join(" ")}) starts ${other.commandId}`).toBe(false);
            }
        }
    });

    it("has the shortcuts the app always had", () => {
        const expected: Record<string, string> = {
            "palette.open": "Mod+Shift+P",
            "tabs.open": "Mod+T",
            "tabs.restore": "Mod+Shift+T",
            "settings.open": "Mod+,",
            "files.browse": "Mod+Shift+E",
            "files.open": "Mod+O",
            "tabs.close": "Mod+W",
            "tabs.next": "Ctrl+Tab",
            "tabs.previous": "Ctrl+Shift+Tab",
            "note.new": "Mod+N",
            "ai.new-chat": "Mod+Shift+N",
            "note.print": "Mod+P",
            "notes.search-text": "Mod+Shift+F",
            "view.find-in-note": "Mod+F",
            "view.toggle-sidebar": "Mod+B",
            "theme.toggle": "Mod+Shift+M",
            "app.reload": "Mod+R",
            "ai.assistant": "Mod+Shift+A",
        };
        for (const [id, shortcut] of Object.entries(expected)) {
            expect(findCommand(id)?.shortcuts, id).toEqual([shortcut]);
        }
        expect(findCommand("view.focus-mode")?.shortcuts).toBeUndefined();
    });

    it("leaves out AI commands where AI is not supported", () => {
        mocks.supportsAI.mockReturnValue(false);

        const ids = availableAppCommands().map((command) => command.id);

        expect(ids).not.toContain("ai.assistant");
        expect(ids).not.toContain("ai.new-chat");
        expect(ids).toContain("tabs.open");
    });

    it("titles the theme command after the theme it switches to", () => {
        expect(commandTitle(findCommand("theme.toggle")!)).toBe("Light Mode");
    });

    it("opens the picker on the list each command is for, and closes it when asked again", () => {
        const picker = () => usePickerStore.getState();
        pickerDispatch.close();

        findCommand("tabs.open")!.run(context());
        expect(picker()).toMatchObject({ open: true, source: "tabs" });
        findCommand("tabs.open")!.run(context());
        expect(picker().open).toBe(false);

        findCommand("notes.find")!.run(context());
        expect(picker()).toMatchObject({ open: true, source: "notes" });
        findCommand("notes.recent")!.run(context());
        expect(picker()).toMatchObject({ open: true, source: "recent" });
        findCommand("notes.search-text")!.run(context());
        expect(picker()).toMatchObject({ open: true, source: "text" });
        findCommand("palette.open")!.run(context());
        expect(picker()).toMatchObject({ open: true, source: "commands" });
        pickerDispatch.close();
    });

    it.each([
        { type: "tab", noteId: "note-1", expectedPath: "/note/note-1", method: "selectNoteById" },
        { type: AI_CHAT_TAB_TYPE, noteId: "chat-1", expectedPath: "/chat?chatId=chat-1", method: "addAiChatTab" },
        {
            type: TERMINAL_TAB_TYPE,
            noteId: "terminal-1",
            expectedPath: "/terminal/terminal-1",
            method: "addTerminalTab",
        },
    ] as const)("restores a closed $type tab", async ({ type, noteId, expectedPath, method }) => {
        rememberClosedTab({
            id: `${type}-tab`,
            noteId,
            order: 0,
            project: "workspace",
            type,
            createdAt: new Date("2024-01-01T00:00:00.000Z"),
            updatedAt: new Date("2024-01-01T00:00:00.000Z"),
            scrollY: 0,
        } satisfies Tab);
        const navigate = vi.fn();

        await findCommand("tabs.restore")!.run(context(navigate));

        expect(mocks.dispatch[method]).toHaveBeenCalledWith(noteId);
        expect(navigate).toHaveBeenCalledWith(expectedPath);
        expect(takeRecentlyClosedTab()).toBeNull();
    });

    it("does nothing when there are no recently closed tabs", async () => {
        const navigate = vi.fn();

        await findCommand("tabs.restore")!.run(context(navigate));

        expect(mocks.dispatch.selectNoteById).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
    });

    it("migrates local-only notes before switching workspaces from Open...", async () => {
        let finishMigration!: () => void;
        mocks.migrateNotes.mockReturnValue(new Promise<void>((resolve) => (finishMigration = resolve)));

        const opening = findCommand("files.open")!.run(context());

        await waitFor(() => expect(mocks.migrateNotes).toHaveBeenCalledWith("/workspace"));
        expect(mocks.dispatch.switchWorkspace).not.toHaveBeenCalled();
        finishMigration();
        await opening;
        expect(mocks.dispatch.switchWorkspace).toHaveBeenCalledWith("/workspace");
    });
});

describe("useCommandKeys", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        clearRecentlyClosedTabs();
        mocks.supportsAI.mockReturnValue(true);
    });

    const render = () =>
        renderHook(
            () => {
                useCommandKeys();
                return useLocation();
            },
            { wrapper: MemoryRouter },
        );

    it("runs the command of a pressed key and stops after unmount", async () => {
        rememberClosedTab({
            id: "tab-1",
            noteId: "note-1",
            order: 0,
            project: "workspace",
            type: "tab",
            createdAt: new Date("2024-01-01T00:00:00.000Z"),
            updatedAt: new Date("2024-01-01T00:00:00.000Z"),
            scrollY: 0,
        });
        const { result, unmount } = render();

        let event!: KeyboardEvent;
        await act(async () => {
            event = press({ key: "T", ctrlKey: true, shiftKey: true });
        });

        expect(event.defaultPrevented).toBe(true);
        expect(mocks.dispatch.selectNoteById).toHaveBeenCalledWith("note-1");
        expect(result.current.pathname).toBe("/note/note-1");

        unmount();
        pickerDispatch.close();
        press({ key: "P", ctrlKey: true, shiftKey: true });
        expect(usePickerStore.getState().open).toBe(false);
    });

    it("toggles the sidebar with Ctrl+B only when nothing else handled the key", () => {
        render();
        const handled = (event: Event): void => event.preventDefault();

        window.addEventListener("keydown", handled, true);
        press({ key: "b", ctrlKey: true });
        window.removeEventListener("keydown", handled, true);
        expect(mocks.toggleSidebar).not.toHaveBeenCalled();

        press({ key: "b", ctrlKey: true });
        expect(mocks.toggleSidebar).toHaveBeenCalledOnce();
    });

    it("still runs Browse files when the editor already handled the key", () => {
        render();
        const handled = (event: Event): void => event.preventDefault();

        window.addEventListener("keydown", handled, true);
        press({ key: "E", ctrlKey: true, shiftKey: true });
        window.removeEventListener("keydown", handled, true);

        expect(mocks.dispatch.directoryBrowserDialog).toHaveBeenCalledWith(true);
    });
});
