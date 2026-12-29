import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type {} from "../../packages/editor/src/preload";

async function launch(directory: string): Promise<ElectronApplication> {
    const bootstrap = path.join(directory, "bootstrap.cjs");
    const resources = process.platform === "darwin" ? "writeme.app/Contents/Resources" : "resources";
    const entry =
        process.env.CONTEXT_NATIVE_ENTRY ??
        `out/writeme-${process.platform}-${process.arch}/${resources}/app.asar/.vite/build/main.js`;
    await writeFile(
        bootstrap,
        `const { app } = require("electron");\napp.setPath("appData", ${JSON.stringify(directory)});\napp.setPath("userData", ${JSON.stringify(directory)});\nrequire(${JSON.stringify(path.resolve(entry))});\n`,
    );
    return electron.launch({
        args: [bootstrap, "--no-sandbox", "--workspace-instance"],
        env: { ...process.env, NODE_ENV: "production" },
        timeout: 30_000,
    });
}

const pickFolder = async (application: ElectronApplication, folder: string): Promise<void> => {
    await application.evaluate(({ dialog }, chosen) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] });
    }, folder);
};

const openFromPicker = async (page: Page, command: string, item: string | RegExp): Promise<void> => {
    await page.getByRole("contentinfo", { name: "Status" }).getByRole("button", { name: "Commands", exact: true }).click();
    const commands = page.getByRole("dialog", { name: "Command palette" });
    await commands.getByRole("combobox").fill(command);
    await commands.getByRole("option", { name: new RegExp(`^${command}`) }).first().click();
    const workspaces = page.getByRole("dialog", { name: "Workspaces" });
    await expect(workspaces).toBeVisible();
    await workspaces.getByRole("option", { name: item }).click();
};

test("remembers the folders that were opened and reopens one from the start screen and the picker", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "writeme-recent-native-"));
    const first = await realpath(await mkdir(path.join(directory, "first-notes"), { recursive: true }).then(() => path.join(directory, "first-notes")));
    const second = await realpath(await mkdir(path.join(directory, "second-notes"), { recursive: true }).then(() => path.join(directory, "second-notes")));
    let application: ElectronApplication | undefined;
    try {
        application = await launch(directory);
        const page = await application.firstWindow();
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({
            timeout: 30_000,
        });
        await expect(page.getByRole("navigation", { name: "Recent workspaces" })).toHaveCount(0);

        await pickFolder(application, first);
        await openFromPicker(page, "Open a recent workspace", "Open a folder…");
        await expect(page.getByLabel("Current workspace")).toContainText("first-notes", { timeout: 30_000 });

        await pickFolder(application, second);
        await openFromPicker(page, "Open a recent workspace", "Open a folder…");
        await expect(page.getByLabel("Current workspace")).toContainText("second-notes", { timeout: 30_000 });

        const row = page.getByRole("navigation", { name: "Recent workspaces" });
        await expect(row.getByRole("button", { name: "first-notes" })).toBeVisible();
        await expect(row.getByRole("button", { name: "second-notes" })).toHaveCount(0);

        await row.getByRole("button", { name: "first-notes" }).click();
        await expect(page.getByLabel("Current workspace")).toContainText("first-notes", { timeout: 30_000 });

        await openFromPicker(page, "Open a recent workspace", /second-notes/);
        await expect(page.getByLabel("Current workspace")).toContainText("second-notes", { timeout: 30_000 });

        await rm(first, { recursive: true, force: true });
        await page.getByRole("navigation", { name: "Recent workspaces" }).getByRole("button", { name: "first-notes" }).click();
        await expect(page.getByRole("dialog", { name: "Workspaces" })).toBeVisible();
        await expect(page.getByRole("dialog", { name: "Workspaces" }).getByRole("option", { name: /first-notes/ })).toHaveCount(0);
    } finally {
        await application?.close();
        await rm(directory, { recursive: true, force: true });
    }
});
