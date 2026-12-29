import { _electron as electron, expect, test } from "@playwright/test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("a downloaded update never opens a blocking dialog, so the app keeps taking clicks", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "writeme-update-native-"));
    const resources = process.platform === "darwin" ? "writeme.app/Contents/Resources" : "resources";
    const entry =
        process.env.CONTEXT_NATIVE_ENTRY ??
        `out/writeme-${process.platform}-${process.arch}/${resources}/app.asar/.vite/build/main.js`;
    const bootstrap = path.join(directory, "bootstrap.cjs");
    await writeFile(
        bootstrap,
        `const { app, autoUpdater } = require("electron");
app.setPath("appData", ${JSON.stringify(directory)});
app.setPath("userData", ${JSON.stringify(directory)});
Object.defineProperty(app, "isPackaged", { value: true });
app.getVersion = () => "0.0.1";
autoUpdater.setFeedURL = () => {};
autoUpdater.checkForUpdates = () => {};
require(${JSON.stringify(path.resolve(entry))});
`,
    );
    const application = await electron.launch({
        args: [bootstrap, "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production" },
        timeout: 30_000,
    });
    try {
        const page = await application.firstWindow();
        await application.evaluate(({ BrowserWindow }) => {
            const window = BrowserWindow.getAllWindows()[0];
            window?.setMinimumSize(1100, 700);
            window?.setContentSize(1280, 800);
        });
        await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeGreaterThanOrEqual(1024);
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({
            timeout: 30_000,
        });
        const dialogCalls = await application.evaluate(({ autoUpdater, dialog }) => {
            const scope = globalThis as unknown as { __dialogCalls: number };
            scope.__dialogCalls = 0;
            dialog.showMessageBox = (async () => {
                scope.__dialogCalls += 1;
                return { response: 1, checkboxChecked: false };
            }) as unknown as typeof dialog.showMessageBox;
            const listeners = autoUpdater.listenerCount("update-downloaded");
            autoUpdater.emit("update-downloaded", {}, "", "v9.9.9", new Date(), "");
            return { listeners };
        });
        expect(dialogCalls.listeners).toBeGreaterThan(0);
        await expect
            .poll(() => application.evaluate(() => (globalThis as unknown as { __dialogCalls: number }).__dialogCalls))
            .toBe(0);
        await page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: "Settings" }).click();
        await expect(page).toHaveURL(/settings/);
    } finally {
        await application.close().catch(() => undefined);
        await rm(directory, { recursive: true, force: true });
    }
});
