// @vitest-environment node
import { EventEmitter } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const userData = vi.hoisted(() => ({ dir: "" }));

vi.mock("electron", () => ({
    app: { getPath: () => userData.dir },
}));

import { markCliRendererReady, startCliServer, stopCliServer } from "@/main-process/cli-server";

type FakeWebContents = EventEmitter & { id: number; isLoading: () => boolean; send: ReturnType<typeof vi.fn> };

function createWindow(id: number) {
    const webContents = Object.assign(new EventEmitter(), {
        id,
        isLoading: () => false,
        send: vi.fn(),
    }) as FakeWebContents;
    return { webContents, show: vi.fn(), focus: vi.fn() };
}

// Mirrors getSocketPath() in cli-server.ts: a named pipe on Windows, a socket file in the user data directory elsewhere.
function getSocketPath(): string {
    return process.platform === "win32" ? String.raw`\\.\pipe\writeme-cli` : path.join(userData.dir, "writeme.sock");
}

function sendOpenFile(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection(getSocketPath());
        let reply = "";
        socket.on("connect", () =>
            socket.write(JSON.stringify({ action: "open-file", filePath, wait: false, requestId: filePath }) + "\n"),
        );
        socket.on("data", (chunk) => {
            reply += chunk;
        });
        socket.on("end", () => resolve(reply.trim()));
        socket.on("error", reject);
    });
}

function canConnect(): Promise<boolean> {
    return new Promise((resolve) => {
        const socket = net.createConnection(getSocketPath());
        socket.on("connect", () => {
            socket.destroy();
            resolve(true);
        });
        socket.on("error", () => resolve(false));
    });
}

// Connecting works for both socket files and Windows named pipes, unlike checking that a file exists.
async function waitForServer(): Promise<void> {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await canConnect()) {return;}
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("CLI server did not start");
}

describe("cli server renderer readiness", () => {
    beforeEach(() => {
        userData.dir = fs.mkdtempSync(path.join(os.tmpdir(), "wm-cli-"));
    });

    afterEach(() => {
        stopCliServer();
        fs.rmSync(userData.dir, { recursive: true, force: true });
    });

    async function start(id: number) {
        const win = createWindow(id);
        startCliServer(win as never);
        await waitForServer();
        markCliRendererReady(win.webContents as never, null);
        return win;
    }

    it("delivers an open once the renderer is ready", async () => {
        const win = await start(1);
        expect(await sendOpenFile("/tmp/a.png")).toContain("opened");
        expect(win.webContents.send).toHaveBeenCalledWith(
            "app:open-file",
            expect.objectContaining({ filePath: "/tmp/a.png" }),
        );
    });

    it("stays ready across in-page navigations and subframe loads", async () => {
        const win = await start(2);
        win.webContents.emit("did-start-loading");
        win.webContents.emit("did-start-navigation", { isMainFrame: true, isSameDocument: true });
        win.webContents.emit("did-start-navigation", { isMainFrame: false, isSameDocument: false });
        await sendOpenFile("/tmp/b.png");
        expect(win.webContents.send).toHaveBeenCalledTimes(1);
    });

    it("queues opens during a full reload and delivers them when the renderer is ready again", async () => {
        const win = await start(3);
        win.webContents.emit("did-start-navigation", { isMainFrame: true, isSameDocument: false });
        await sendOpenFile("/tmp/c.png");
        expect(win.webContents.send).not.toHaveBeenCalled();
        markCliRendererReady(win.webContents as never, null);
        expect(win.webContents.send).toHaveBeenCalledTimes(1);
    });

    it("flushes opens queued while loading once loading stops", async () => {
        const win = createWindow(4);
        let loading = true;
        win.webContents.isLoading = () => loading;
        startCliServer(win as never);
        await waitForServer();
        markCliRendererReady(win.webContents as never, null);
        await sendOpenFile("/tmp/d.png");
        expect(win.webContents.send).not.toHaveBeenCalled();
        loading = false;
        win.webContents.emit("did-stop-loading");
        expect(win.webContents.send).toHaveBeenCalledTimes(1);
    });
});
