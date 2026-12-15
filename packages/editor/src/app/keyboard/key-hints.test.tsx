import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCommand, CommandContext } from "./command-types";

const mocks = vi.hoisted(() => ({
    navigate: vi.fn(),
    note: null as unknown,
}));

vi.mock("@/store/global.store", () => ({
    globalDispatch: {},
    globalState: () => ({ theme: "dark", note: mocks.note, notes: [], directory: null }),
    useGlobalStore: () => [{ tabs: [], activeTabId: null, terminalSessions: [] }, {}],
}));
vi.mock("@/store/ui.store", () => ({ uiDispatch: {} }));
vi.mock("@/lib/is-electron", () => ({ isElectron: vi.fn(() => false) }));
vi.mock("./use-command-context", () => ({
    useCommandContext: (): CommandContext => ({
        navigate: mocks.navigate,
        location: { pathname: "/", search: "" },
        tabs: { cycle: vi.fn(), select: vi.fn(), closeCurrent: vi.fn(), closeAll: vi.fn() },
    }),
}));
vi.mock("./use-key-settings", () => ({ useKeyOverrides: () => ({}), useSequenceChord: () => "Mod+;" }));

const { KEY_HINTS_DELAY_MS, KeyHints, keyHintRows } = await import("./key-hints");
const { sequenceDispatch, useSequenceStore } = await import("./sequence-store");
const { pickerDispatch, usePickerStore } = await import("@/app/picker/picker-store");

const command = (id: string, extra: Partial<AppCommand> = {}): AppCommand => ({
    id,
    title: id,
    description: id,
    group: "Actions",
    run: () => undefined,
    ...extra,
});
const context = {} as CommandContext;

describe("keyHintRows", () => {
    const find = command("notes.find", { title: "Open note" });
    const hidden = command("note.rename", { title: "Rename", when: () => false });
    const lookup = (id: string) => [find, hidden].find((item) => item.id === id);

    it("names a command by its title and a group by what it holds", () => {
        const rows = keyHintRows(
            [
                { key: "f", commandId: "notes.find" },
                { key: "g", commandId: null },
                { key: "x", commandId: null },
            ],
            [],
            context,
            lookup,
        );

        expect(rows.map((row) => [row.key, row.label, row.more])).toEqual([
            ["f", "Open note", false],
            ["g", "Go to", true],
            ["x", "More keys", true],
        ]);
    });

    it("leaves out a command that does not make sense now, or does not exist", () => {
        const rows = keyHintRows(
            [
                { key: "r", commandId: "note.rename" },
                { key: "z", commandId: "gone" },
            ],
            ["m"],
            context,
            lookup,
        );

        expect(rows).toEqual([]);
    });
});

describe("KeyHints", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
        mocks.note = null;
        act(() => pickerDispatch.close());
        act(() => sequenceDispatch.reset());
    });
    afterEach(() => {
        act(() => sequenceDispatch.reset());
        vi.useRealTimers();
    });

    const start = (...keys: Array<string>) => {
        act(() => sequenceDispatch.start());
        if (keys.length > 0) {act(() => sequenceDispatch.setKeys(keys));}
    };
    const pause = (ms = KEY_HINTS_DELAY_MS) => act(() => void vi.advanceTimersByTime(ms));

    it("shows nothing when no sequence is active", () => {
        render(<KeyHints />);
        pause(2000);

        expect(screen.queryByRole("status")).toBeNull();
    });

    it("waits for a pause, so a sequence typed at speed never shows it", () => {
        render(<KeyHints />);

        start();
        pause(KEY_HINTS_DELAY_MS - 1);
        expect(screen.queryByRole("status")).toBeNull();
        start("f");
        pause(KEY_HINTS_DELAY_MS - 1);
        expect(screen.queryByRole("status")).toBeNull();

        pause(1);
        expect(screen.getByRole("status")).toBeInTheDocument();
    });

    it("lists the first keys, then narrows to the keys of the group", () => {
        render(<KeyHints />);

        start();
        pause();
        const panel = screen.getByRole("status");
        expect(panel).toHaveTextContent("Find");
        expect(panel).toHaveTextContent("Go to");
        expect(panel).toHaveTextContent("Commander");

        start("f");
        expect(screen.queryByRole("status")).toBeNull();
        pause();
        expect(screen.getByRole("status")).toHaveTextContent("Open note");
        expect(screen.getByRole("status")).not.toHaveTextContent("Commander");
        expect(screen.getByRole("status")).toHaveTextContent("Find");
    });

    it("is gone when the sequence ends", () => {
        render(<KeyHints />);

        start("f");
        pause();
        expect(screen.getByRole("status")).toBeInTheDocument();

        act(() => sequenceDispatch.reset());
        expect(screen.queryByRole("status")).toBeNull();
    });

    it("leaves out the commands that do not make sense now", () => {
        render(<KeyHints />);

        start("m");
        pause();
        expect(screen.getByRole("status")).not.toHaveTextContent("Rename current note");

        mocks.note = { id: "n", title: "Note" };
        start("m", "x");
        start("m");
        pause();
        expect(screen.getByRole("status")).toHaveTextContent("Rename current note");
    });

    it("runs the command of a row that is clicked, and ends the sequence", () => {
        render(<KeyHints />);

        start("f");
        pause();
        fireEvent.click(screen.getByRole("button", { name: /Open note/ }));

        expect(usePickerStore.getState()).toMatchObject({ open: true, source: "notes" });
        expect(useSequenceStore.getState().active).toBe(false);
    });

    it("goes into a group when its row is clicked", () => {
        render(<KeyHints />);

        start();
        pause();
        fireEvent.click(screen.getByRole("button", { name: /Find/ }));

        expect(useSequenceStore.getState()).toMatchObject({ active: true, keys: ["f"] });
    });

    it("does not take focus", () => {
        const input = document.createElement("input");
        document.body.append(input);
        input.focus();
        render(<KeyHints />);

        start();
        pause();

        expect(document.activeElement).toBe(input);
        input.remove();
    });
});
