// @vitest-environment node
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listeners, spawned } = vi.hoisted(() => ({
    listeners: new Map<string, (...args: Array<any>) => void>(),
    spawned: [] as Array<{
        kill: ReturnType<typeof vi.fn>;
        write: ReturnType<typeof vi.fn>;
        resize: ReturnType<typeof vi.fn>;
        exit: (code?: number) => void;
        data: (chunk: string) => void;
    }>,
}));

vi.mock("electron", () => ({
    app: { getPath: () => "/tmp" },
    ipcMain: {
        on: vi.fn((channel: string, listener: (...args: Array<any>) => void) => void listeners.set(channel, listener)),
    },
}));
vi.mock("node-pty", () => ({
    spawn: vi.fn(() => {
        let onExit: (event: { exitCode: number; signal?: number }) => void = () => {};
        let onData: (chunk: string) => void = () => {};
        const pty = {
            kill: vi.fn(),
            write: vi.fn(),
            resize: vi.fn(),
            onData: (listener: typeof onData) => void (onData = listener),
            onExit: (listener: typeof onExit) => void (onExit = listener),
        };
        spawned.push({
            kill: pty.kill,
            write: pty.write,
            resize: pty.resize,
            exit: (exitCode = 0) => onExit({ exitCode }),
            data: (chunk) => onData(chunk),
        });
        return pty;
    }),
}));

import { terminalIpcHandler } from "./terminal.ipc";

class Sender extends EventEmitter {
    destroyed = false;
    send = vi.fn();
    isDestroyed = () => this.destroyed;
}

let sender: Sender;
const mainFrame = { url: "app://writeme" };
const spawn = (id: string, senderFrame: unknown = mainFrame) =>
    listeners.get("terminal:spawn")!({ sender: Object.assign(sender, { mainFrame }), senderFrame }, id);
const fromFrame = (senderFrame: unknown) => ({ sender: Object.assign(sender, { mainFrame }), senderFrame });
const kill = (id: string, senderFrame: unknown = mainFrame) =>
    listeners.get("terminal:kill")!(fromFrame(senderFrame), id);
const write = (id: string, data: string, senderFrame: unknown = mainFrame) =>
    listeners.get("terminal:write")!(fromFrame(senderFrame), id, data);
const resize = (id: string, cols: number, rows: number, senderFrame: unknown = mainFrame) =>
    listeners.get("terminal:resize")!(fromFrame(senderFrame), id, cols, rows);

beforeEach(() => {
    listeners.clear();
    spawned.length = 0;
    sender = new Sender();
    terminalIpcHandler();
});

describe("terminal sessions", () => {
    it("keeps the new shell tracked when the replaced shell exits late", () => {
        spawn("tab-1");
        spawn("tab-1");
        const [replaced, current] = spawned;
        expect(replaced!.kill).toHaveBeenCalledTimes(1);

        // the old pty reports its exit only after the new one was registered under the same id
        replaced!.exit();
        kill("tab-1");

        expect(current!.kill).toHaveBeenCalledTimes(1);
        expect(sender.send).not.toHaveBeenCalledWith("terminal:exit", expect.anything());
    });

    it("does not announce an exit for a shell that was replaced", () => {
        spawn("tab-1");
        spawn("tab-1");
        spawned[0]!.exit();
        expect(sender.send.mock.calls.filter(([channel]) => channel === "terminal:exit")).toHaveLength(0);

        spawned[1]!.exit(3);
        expect(sender.send).toHaveBeenCalledWith("terminal:exit", { id: "tab-1", exitCode: 3, signal: undefined });
    });

    it("kills the shell when the window that owns it is destroyed", () => {
        spawn("tab-1");
        sender.destroyed = true;
        sender.emit("destroyed");
        expect(spawned[0]!.kill).toHaveBeenCalledTimes(1);
    });

    it("never sends to a destroyed window", () => {
        spawn("tab-1");
        sender.destroyed = true;
        spawned[0]!.data("output");
        spawned[0]!.exit();
        expect(sender.send).not.toHaveBeenCalled();
    });

    it("does not start a shell for a call from a sub frame", () => {
        spawn("tab-1", { url: "https://evil.example" });
        spawn("tab-2", null);
        expect(spawned).toHaveLength(0);
    });

    it("forwards write and resize from the main frame", () => {
        spawn("tab-1");
        write("tab-1", "ls\r");
        resize("tab-1", 100, 30);
        expect(spawned[0]!.write).toHaveBeenCalledWith("ls\r");
        expect(spawned[0]!.resize).toHaveBeenCalledWith(100, 30);
    });

    it("ignores write, resize and kill from a sub frame", () => {
        spawn("tab-1");
        const subFrame = { url: "https://evil.example" };
        write("tab-1", "rm -rf ~\r", subFrame);
        resize("tab-1", 100, 30, subFrame);
        kill("tab-1", subFrame);
        write("tab-1", "rm -rf ~\r", null);
        expect(spawned[0]!.write).not.toHaveBeenCalled();
        expect(spawned[0]!.resize).not.toHaveBeenCalled();
        expect(spawned[0]!.kill).not.toHaveBeenCalled();
    });
});
