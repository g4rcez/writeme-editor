import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { access, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { currentBuild, generateWorkspace, ipcCounts, launchMeasured, readFileCalls, snapshot, waitForQuiescence, type MeasuredApp } from "../helpers/memory-harness";
import type { } from "../../packages/editor/src/preload";

type StoredView = { id: string; title: string; createdAt: string; updatedAt: string };

async function launchViewsApp(directory: string): Promise<ElectronApplication> {
    const bootstrap = path.join(directory, "bootstrap.cjs");
    const main = path.resolve(".vite/build/main.js");
    await writeFile(
        bootstrap,
        `const { app } = require("electron");\napp.setPath("appData", ${JSON.stringify(directory)});\napp.setPath("userData", ${JSON.stringify(directory)});\nrequire(${JSON.stringify(main)});\n`,
    );
    // Workspace instances avoid shared proxy ports, CLI sockets and OS shortcuts.
    return electron.launch({ args: [bootstrap, "--no-sandbox", "--workspace-instance"], timeout: 30_000 });
}

async function openViews(page: Page): Promise<void> {
    await page.evaluate(() => {
        location.hash = "#/views";
    });
    await expect(page.getByRole("main").getByRole("heading", { name: "Views", exact: true })).toBeVisible();
}

async function storedViews(page: Page): Promise<Array<StoredView>> {
    return page.evaluate(() => window.electronAPI.db.getAll<StoredView>("views"));
}

test("adds, reloads, edits and reopens the starter Views through Electron SQLite", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "writeme-views-native-"));
    let application: ElectronApplication | undefined;
    const errors: Array<string> = [];
    try {
        application = await launchViewsApp(directory);
        let page = await application.firstWindow();
        page.on("pageerror", (error) => errors.push(error.message));
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
        const userData = await application.evaluate(({ app }) => app.getPath("userData"));
        expect(userData === directory || userData.startsWith(`${directory}${path.sep}`)).toBe(true);
        await openViews(page);
        await expect(page.getByText("No Views yet. Create one to query your notes.", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Add starter Views", exact: true }).click();
        await expect(page.getByRole("button", { name: "Recently edited", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Reading queue", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Status board", exact: true })).toBeVisible();
        await expect(page.getByRole("alert")).toHaveCount(0);
        await access(path.join(userData, "writeme.sqlite"));
        const original = await storedViews(page);
        expect(original).toHaveLength(3);
        for (const view of original) {
            expect(typeof view.createdAt).toBe("string");
            expect(typeof view.updatedAt).toBe("string");
            expect(Number.isFinite(Date.parse(view.updatedAt))).toBe(true);
        }
        await page.reload();
        await expect(page.getByRole("button", { name: "Recently edited", exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Reading queue", exact: true }).click();
        const title = page.getByTitle("View title", { exact: true });
        await expect(title).toHaveValue("Reading queue");
        await title.fill("My reading queue");
        await title.press("Tab");
        await expect
            .poll(async () => (await storedViews(page)).find((view) => view.title === "My reading queue")?.title)
            .toBe("My reading queue");
        await page.getByRole("button", { name: "All Views", exact: true }).click();
        await expect(page.getByRole("button", { name: "My reading queue", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Add starter Views", exact: true })).toHaveCount(0);
        await page.getByRole("button", { name: "Recently edited", exact: true }).click();
        await expect(title).toHaveValue("Recently edited");
        await page.reload();
        await expect(title).toHaveValue("Recently edited");
        await application.close();
        application = undefined;
        application = await launchViewsApp(directory);
        page = await application.firstWindow();
        page.on("pageerror", (error) => errors.push(error.message));
        await openViews(page);
        await expect(page.getByRole("button", { name: "Recently edited", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "My reading queue", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Add starter Views", exact: true })).toHaveCount(0);
        await expect(page.getByRole("alert")).toHaveCount(0);
        expect((await storedViews(page)).map((view) => view.id).sort()).toEqual(original.map((view) => view.id).sort());
        await page.getByRole("button", { name: "My reading queue", exact: true }).click();
        await expect(page.getByTitle("View title", { exact: true })).toHaveValue("My reading queue");
        expect(errors).toEqual([]);
    } finally {
        await application?.close();
        await rm(directory, { recursive: true, force: true });
    }
});

test("searches the text of a folder workspace without loading its notes in the window", async () => {
    test.setTimeout(180_000);
    const directory = await realpath(await mkdtemp(path.join(tmpdir(), "writeme-text-search-native-")));
    let measured: MeasuredApp | undefined;
    try {
        // About 30 MB of text: loading it in the window would show in the heap.
        await generateWorkspace(directory, {
            notes: 1500,
            folders: 30,
            noteChars: 20_000,
            dotFiles: 20,
            bigNotes: 0,
            bigNoteChars: 0,
        });
        await writeFile(path.join(directory, "harbour.md"), "# Harbour\n\nQuiet morning\n\nThe lighthouse keeper counted seven gulls\n");
        await writeFile(path.join(directory, ".venv", "secret.md"), "The lighthouse keeper in an ignored folder\n");
        // The notes are read from the folder once the setting is saved, so a first run saves it.
        const seed = await launchMeasured(currentBuild(), directory);
        await expect(seed.page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({ timeout: 60_000 });
        await seed.page.evaluate(async (folder) => {
            await window.electronAPI.db.save("settings", {
                id: "directory",
                name: "directory",
                value: JSON.stringify(folder),
                type: "setting",
                createdAt: new Date(),
                updatedAt: new Date(),
            });
        }, directory);
        await seed.close();
        measured = await launchMeasured(currentBuild(), directory, seed.userData);
        const { app, page } = measured;
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({ timeout: 60_000 });
        await expect(page.getByRole("link", { name: /harbour/i }).first()).toBeVisible({ timeout: 60_000 });
        await waitForQuiescence(app);

        await page.keyboard.press("ControlOrMeta+Shift+f");
        const search = page.getByRole("dialog", { name: "Search text in notes" });
        await expect(search.getByRole("combobox")).toBeFocused();
        const before = await snapshot(app, { gc: true });
        const readsBefore = readFileCalls(await ipcCounts(app));

        await search.getByRole("combobox").fill("alpha beta");
        await expect(search.getByRole("option").first()).toBeVisible({ timeout: 15_000 });
        await search.getByRole("combobox").fill("lighthouse keeper");
        await expect(search.getByRole("option")).toHaveCount(1, { timeout: 15_000 });
        await expect(search.getByRole("option")).toContainText("counted seven gulls");

        const after = await snapshot(app, { gc: true });
        expect(readFileCalls(await ipcCounts(app)) - readsBefore).toBeLessThanOrEqual(5);
        expect(after.jsHeapMB - before.jsHeapMB).toBeLessThan(10);

        await page.keyboard.press("Enter");
        await expect(page.locator(".ProseMirror").first()).toContainText("seven gulls", { timeout: 15_000 });
        await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe("lighthouse keeper");
    } finally {
        await measured?.close();
        if (measured) {await rm(measured.userData, { recursive: true, force: true });}
        await rm(directory, { recursive: true, force: true });
    }
});
