// @vitest-environment node
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { handlers } = vi.hoisted(() => ({ handlers: new Map<string, (...args: Array<any>) => Promise<any>>() }));

vi.mock("electron", () => ({
    ipcMain: { handle: vi.fn((channel: string, handler: (...args: Array<any>) => Promise<any>) => void handlers.set(channel, handler)) },
}));

import { executionIpcHandler } from "./execution.ipc";

const mainFrame = { url: "app://writeme" };
const eventFrom = (sender: EventEmitter, senderFrame: unknown = mainFrame) => ({ sender: Object.assign(sender, { mainFrame }), senderFrame });

const run = (command: string, args: Array<string>, sender: EventEmitter = new EventEmitter(), code = "") =>
    handlers.get("execution:run")!(eventFrom(sender), command, args, code);

beforeEach(() => {
    handlers.clear();
    executionIpcHandler();
});

afterEach(() => vi.useRealTimers());

describe("execution:run", () => {
    it("caps the captured output instead of buffering everything", async () => {
        const result = await run(process.execPath, ["-e", "process.stdout.write('x'.repeat(5_000_000))"]);
        expect(result.exitCode).toBe(0);
        expect(result.stdout.length).toBe(1_000_000);
    });

    it("kills a process that outlives the timeout", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const pending = run(process.execPath, ["-e", "setInterval(() => {}, 1000)"]);
        await vi.advanceTimersByTimeAsync(60_000);
        const result = await pending;
        expect(result.exitCode).toBeNull();
        expect(result.stderr).toContain("timed out");
    });

    it("kills the process when the window that started it is destroyed", async () => {
        const sender = new EventEmitter();
        const pending = run(process.execPath, ["-e", "setInterval(() => {}, 1000)"], sender);
        await new Promise((resolve) => setTimeout(resolve, 300));
        sender.emit("destroyed");
        const result = await pending;
        expect(result.exitCode).toBeNull();
        expect(sender.listenerCount("destroyed")).toBe(0);
    });

    it("leaves no listener on the window after a normal run", async () => {
        const sender = new EventEmitter();
        const result = await run(process.execPath, ["-e", "console.log('ok')"], sender);
        expect(result.stdout).toBe("ok\n");
        expect(sender.listenerCount("destroyed")).toBe(0);
    });

    it("rejects a call from a sub frame", async () => {
        const call = handlers.get("execution:run")!(eventFrom(new EventEmitter(), { url: "https://evil.example" }), process.execPath, ["-e", "0"], "");
        await expect(call).rejects.toThrow("Execution access denied.");
    });

    it("rejects a call whose sender frame is gone", async () => {
        const call = handlers.get("execution:run")!(eventFrom(new EventEmitter(), null), process.execPath, ["-e", "0"], "");
        await expect(call).rejects.toThrow("Execution access denied.");
    });

    it("returns the exit code when the process exits without reading its stdin", async () => {
        const result = await run(process.execPath, ["-e", "process.exit(3)"], new EventEmitter(), "x".repeat(5_000_000));
        expect(result.exitCode).toBe(3);
    });
});
