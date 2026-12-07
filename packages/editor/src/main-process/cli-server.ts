import { app, type BrowserWindow, type WebContents } from "electron";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { allowCliEditorFile, revokeCliEditorFile } from "./cli-file-access";

type CliMessage =
    | {
          action: "open-file";
          filePath: string | null;
          wait: boolean;
          requestId: string;
      }
    | { action: "open-folder"; folderPath: string; requestId: string };

type WaitEntry = { socket: net.Socket };
type CliServerOptions = {
    getCurrentWorkspacePath?: () => string | null;
    openWorkspaceInNewInstance?: (folderPath: string) => void;
};
type PendingRendererSend = {
    webContentsId: number;
    send: () => void;
};

const waitConnections = new Map<string, WaitEntry>();
const readyWebContentsIds = new Set<number>();
const workspacePathByWebContentsId = new Map<number, string | null>();
const pendingRendererSends: Array<PendingRendererSend> = [];
let server: net.Server | null = null;
let windowRef: BrowserWindow | null = null;
let cliServerOptions: CliServerOptions = {};

function getSocketPath(): string {
    if (process.platform === "win32") {
        return String.raw`\\.\pipe\writeme-cli`;
    }
    return path.join(app.getPath("userData"), "writeme.sock");
}

export function startCliServer(mainWindow: BrowserWindow, options: CliServerOptions = {}): void {
    windowRef = mainWindow;
    cliServerOptions = options;
    // Only a new main-frame document discards the renderer's ready handshake. `did-start-loading` also fires for in-page
    // (hash) navigations and subframes: the renderer stays mounted and never announces readiness again, so clearing
    // on it left every CLI open queued forever.
    mainWindow.webContents.on("did-start-navigation", (details) => {
        if (details.isMainFrame && !details.isSameDocument) {
            readyWebContentsIds.delete(mainWindow.webContents.id);
        }
    });
    mainWindow.webContents.on("did-stop-loading", () => {
        if (readyWebContentsIds.has(mainWindow.webContents.id)) {
            flushPendingRendererSends(mainWindow.webContents.id);
        }
    });
    const socketPath = getSocketPath();

    if (process.platform !== "win32") {
        try {
            fs.unlinkSync(socketPath);
        } catch {
            // no stale socket
        }
    }

    server = net.createServer((socket) => {
        let buffer = "";

        socket.on("data", (data) => {
            buffer += data.toString();
            const nl = buffer.indexOf("\n");
            if (nl === -1) {return;}
            const line = buffer.slice(0, nl);
            buffer = buffer.slice(nl + 1);
            try {
                const msg = JSON.parse(line) as CliMessage;
                handleCliMessage(socket, msg);
            } catch {
                socket.end();
            }
        });

        socket.on("error", () => socket.destroy());
    });

    server.listen(socketPath, () => {
    });

    server.on("error", (err) => {
        console.error("CLI server error:", err);
    });
}

function flushPendingRendererSends(webContentsId: number): void {
    const ready = pendingRendererSends.filter((pending) => pending.webContentsId === webContentsId);
    if (ready.length === 0) {return;}
    for (const pending of ready) {
        pendingRendererSends.splice(pendingRendererSends.indexOf(pending), 1);
    }
    for (const pending of ready) {pending.send();}
}

export function markCliRendererReady(webContents: WebContents, workspacePath: string | null): void {
    readyWebContentsIds.add(webContents.id);
    workspacePathByWebContentsId.set(webContents.id, workspacePath);
    flushPendingRendererSends(webContents.id);
}

function sendToRendererWhenReady(targetWindow: BrowserWindow, channel: string, payload: Record<string, unknown>): void {
    const webContentsId = targetWindow.webContents.id;
    const send = () => targetWindow.webContents.send(channel, payload);
    if (!readyWebContentsIds.has(webContentsId) || targetWindow.webContents.isLoading()) {
        pendingRendererSends.push({ webContentsId, send });
        return;
    }
    send();
}

function finishOpenFolderSocket(
    socket: net.Socket | null,
    response: Record<string, string> = { status: "opened" },
): void {
    if (!socket || socket.destroyed) {return;}
    socket.write(JSON.stringify(response) + "\n");
    socket.end();
}

function handleOpenFolderMessage(socket: net.Socket | null, folderPath: string): void {
    if (!windowRef) {
        finishOpenFolderSocket(socket, { status: "error", message: "no window" });
        return;
    }

    const webContentsId = windowRef.webContents.id;
    const currentWorkspacePath =
        workspacePathByWebContentsId.get(webContentsId) ?? cliServerOptions.getCurrentWorkspacePath?.() ?? null;

    if (currentWorkspacePath && path.resolve(currentWorkspacePath) === path.resolve(folderPath)) {
        windowRef.show();
        windowRef.focus();
        finishOpenFolderSocket(socket);
        return;
    }

    if (cliServerOptions.openWorkspaceInNewInstance) {
        cliServerOptions.openWorkspaceInNewInstance(folderPath);
        finishOpenFolderSocket(socket);
        return;
    }

    windowRef.show();
    windowRef.focus();
    sendToRendererWhenReady(windowRef, "app:open-folder", {
        folderPath,
    });
    finishOpenFolderSocket(socket);
}

function handleCliMessage(socket: net.Socket, msg: CliMessage): void {
    if (msg.action === "open-file") {
        const { filePath, wait, requestId } = msg;

        if (!windowRef) {
            socket.end();
            return;
        }

        windowRef.show();
        windowRef.focus();

        if (filePath) {
            // The user named this exact path on the command line, so the renderer may read it even outside the
            // workspace (an image or note anywhere on disk). Plain opens keep the grant for the app session since the
            // socket closes at once; `--wait` ties it to the connection below.
            allowCliEditorFile(requestId, filePath);
            sendToRendererWhenReady(windowRef, "app:open-file", {
                filePath,
                wait,
                requestId,
            });
        }

        if (wait && filePath) {
            waitConnections.set(requestId, { socket });
            socket.once("close", () => {
                if (waitConnections.get(requestId)?.socket === socket) {
                    waitConnections.delete(requestId);
                    revokeCliEditorFile(requestId);
                }
            });
        } else {
            socket.write(JSON.stringify({ status: "opened" }) + "\n");
            socket.end();
        }
    } else if (msg.action === "open-folder") {
        handleOpenFolderMessage(socket, msg.folderPath);
    }
}

export function notifyFileClosed(requestId: string): void {
    const entry = waitConnections.get(requestId);
    if (entry) {
        entry.socket.write(JSON.stringify({ status: "closed" }) + "\n");
        entry.socket.end();
        revokeCliEditorFile(requestId);
        waitConnections.delete(requestId);
    }
}

export function stopCliServer(): void {
    const activeServer = server;
    server = null;
    for (const [requestId, entry] of waitConnections) {
        revokeCliEditorFile(requestId);
        entry.socket.destroy();
    }
    waitConnections.clear();
    activeServer?.close();
    if (!activeServer) {return;}
    if (process.platform !== "win32") {
        try {
            fs.unlinkSync(getSocketPath());
        } catch {
            // ignore
        }
    }
}
