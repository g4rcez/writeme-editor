import { _electron as electron, expect, test, type ElectronApplication } from "@playwright/test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("shows workspace file status in the Links list and Markdown tags in the note info of the native app", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "writeme-context-native-"));
    const workspace = path.join(directory, "workspace");
    const bootstrap = path.join(directory, "bootstrap.cjs");
    const resources = process.platform === "darwin" ? "writeme.app/Contents/Resources" : "resources";
    const entry =
        process.env.CONTEXT_NATIVE_ENTRY ??
        `out/writeme-${process.platform}-${process.arch}/${resources}/app.asar/.vite/build/main.js`;
    await writeFile(
        bootstrap,
        `const { app } = require("electron");\napp.setPath("appData", ${JSON.stringify(directory)});\napp.setPath("userData", ${JSON.stringify(directory)});\nrequire(${JSON.stringify(path.resolve(entry))});\n`,
    );
    await mkdir(path.join(workspace, "projects", "splinter"), { recursive: true });
    await mkdir(path.join(workspace, "ai"), { recursive: true });
    await writeFile(path.join(workspace, "projects", "splinter", "README.md"), "# Project\n");
    await writeFile(path.join(workspace, "ai", "maestro.md"), "# Maestro\n");
    const content = [
        '[README.md](projects/splinter/README.md "writeme-mention:file:projects/splinter/README.md")',
        '[maestro.md](ai/maestro.md "writeme-mention:file:ai/maestro.md")',
        '[missing.md](missing.md "writeme-mention:file:missing.md")',
        "",
        "#hashtag",
    ].join("\n\n");
    await mkdir(path.join(workspace, "tests"), { recursive: true });
    await writeFile(path.join(workspace, "tests", "md-playground.md"), content);

    let application: ElectronApplication | undefined;
    try {
        application = await electron.launch({
            args: [bootstrap, "--no-sandbox"],
            env: { ...process.env, NODE_ENV: "production" },
        });
        const page = await application.firstWindow();
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({
            timeout: 30_000,
        });
        await application.evaluate(({ dialog }, folder) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
        }, workspace);
        await page.evaluate(async () => {
            const selected = await window.electronAPI.fs.chooseDirectory();
            await window.electronAPI.db.save("settings", {
                id: "directory",
                name: "directory",
                value: JSON.stringify(selected),
                type: "setting",
                createdAt: new Date(),
                updatedAt: new Date(),
            });
        });
        await page.reload();
        await page.evaluate(() => {
            window.location.hash = "/";
        });
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({
            timeout: 30_000,
        });

        const noteIds = await page.evaluate(({ sourcePath, readmePath }) => {
            return window.electronAPI.db.getAll<{ id: string; filePath: string }>("notes").then((notes) => ({
                sourceId: notes.find((note) => note.filePath === sourcePath)?.id ?? null,
                readmeId: notes.find((note) => note.filePath === readmePath)?.id ?? null,
            }));
        }, {
            sourcePath: path.join(workspace, "tests", "md-playground.md"),
            readmePath: path.join(workspace, "projects", "splinter", "README.md"),
        });
        expect(noteIds.sourceId).not.toBeNull();
        expect(noteIds.readmeId).not.toBeNull();
        expect(noteIds.readmeId).not.toBe(noteIds.sourceId);
        await page.evaluate((id) => {
            window.location.hash = `/note/${id}`;
        }, noteIds.sourceId);
        await expect(page.getByRole("textbox", { name: "Note editor", exact: true })).toContainText("#hashtag");
        const sequence = async (...keys: Array<string>): Promise<void> => {
            await page.keyboard.press("ControlOrMeta+;");
            for (const key of keys) {await page.keyboard.press(key);}
        };
        await page.getByRole("textbox", { name: "Note editor", exact: true }).click();
        await sequence("f", "l");
        const links = page.getByRole("dialog", { name: "Links and backlinks" });
        await expect(links.getByText("Files this note refers to")).toBeVisible();
        await expect(links.getByRole("option", { name: /README\.md/ })).toBeVisible();
        await expect(links.getByRole("option", { name: /maestro\.md/ })).toBeVisible();
        await expect(links.getByRole("option", { name: /missing\.md.*Missing from the workspace/ })).toBeVisible();

        await page.keyboard.press("Escape");
        await sequence("m", "i");
        const info = page.getByRole("dialog", { name: "Note info" });
        await expect(info.getByText("#hashtag")).toBeVisible();
        await page.keyboard.press("Escape");

        await sequence("f", "l");
        await links.getByRole("option", { name: /README\.md/ }).click();
        await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`#/note/${noteIds.readmeId}`);
        await expect(page.getByRole("contentinfo", { name: "Status" })).toContainText("README.md", { timeout: 15_000 });
    } finally {
        await application?.close();
        await rm(directory, { recursive: true, force: true });
    }
});
