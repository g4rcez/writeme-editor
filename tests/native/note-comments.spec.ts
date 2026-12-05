import { expect, test, type Page } from "@playwright/test";
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Note } from "../../packages/editor/src/store/note";
import { addNoteComment, selectCommentWords } from "../helpers/comments";

const createNativeNote = async (page: Page, title: string, content: string): Promise<void> => {
    await page
        .getByRole("main")
        .getByRole("button", { name: /^New note/ })
        .first()
        .click();
    const dialog = page.getByRole("dialog", { name: /Create new note/i });
    await dialog.getByTitle("Note title").fill(title);
    await dialog.locator('button[type="submit"]').click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL((url) => /#\/note\/[^/]+$/.test(url.hash));
    const editor = page.getByRole("textbox", { name: "Note editor", exact: true });
    await expect(editor).toBeVisible({ timeout: 30_000 });
    await editor.fill(content);
    await editor.press("ControlOrMeta+s");
    await expect(page.locator(".writeme-editor-status-bar output").first()).toHaveText("Saved", {
        timeout: 15_000,
    });
};

for (const filesystem of [false, true]) {
    test(`persists sentence comments in compiled Electron (${filesystem ? "filesystem" : "SQLite"})`, async ({
        playwright,
    }, testInfo) => {
        // resolved, because Windows runners have a short name (RUNNER~1) in their temporary folder and a folder that a
        // user picks does not
        const directory = await realpath(await mkdtemp(path.join(tmpdir(), "writeme-comments-native-")));
        const folder = path.join(directory, "workspace", "plans");
        await mkdir(folder, { recursive: true });
        const bootstrap = path.join(directory, "bootstrap.cjs");
        const resources = process.platform === "darwin" ? "writeme.app/Contents/Resources" : "resources";
        const entry =
            process.env.COMMENTS_NATIVE_ENTRY ??
            `out/writeme-${process.platform}-${process.arch}/${resources}/app.asar/.vite/build/main.js`;
        await writeFile(
            bootstrap,
            `const { app } = require("electron");\napp.setPath("appData", ${JSON.stringify(directory)});\napp.setPath("userData", ${JSON.stringify(directory)});\nrequire(${JSON.stringify(path.resolve(entry))});\n`,
        );
        const application = await playwright._electron.launch({
            args: [bootstrap, "--no-sandbox"],
            env: { ...process.env, NODE_ENV: "production" },
        });
        try {
            const page = await application.firstWindow();
            const mainWindow = await application.browserWindow(page);
            await mainWindow.evaluate((window) => window.setSize(1280, 900));
            await expect(page).toHaveURL(/^file:/);
            expect(
                (await application.evaluate(({ app }) => app.getPath("userData"))).startsWith(directory + path.sep),
            ).toBe(true);
            await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
            if (filesystem) {
                await application.evaluate(({ dialog }, folder) => {
                    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
                }, folder);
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
            }
            await createNativeNote(page, "advisor", "Review native sentence.");
            await selectCommentWords(page, "Review native sentence.");
            await addNoteComment(page, "Native first comment");
            const panel = page.getByRole("complementary", { name: "Sentence comments" });
            await panel.getByRole("button", { name: "Reply", exact: true }).click();
            await panel.getByRole("textbox", { name: "Comment", exact: true }).fill("Native reply");
            await panel.getByRole("button", { name: "Save comment", exact: true }).click();
            await expect(panel.getByRole("list", { name: "Comments on this text" }).getByRole("listitem")).toHaveCount(
                2,
            );
            await expect(page.locator(".writeme-editor-status-bar output").first()).toHaveText("Saved");
            await page.reload();
            await page
                .getByRole("textbox", { name: "Note editor", exact: true })
                .getByRole("link", { name: "Review native sentence." })
                .click();
            await expect(panel).toContainText("Native reply");
            if (filesystem) {
                expect(await readFile(path.join(folder, "comments_advisor.md"), "utf8")).toContain("- Native reply");
                expect(await readFile(path.join(folder, "advisor.md"), "utf8")).toContain(
                    "[==Review native sentence.==](./comments_advisor.md#review-native-sentence)",
                );
            }
            await page.evaluate(async () => {
                const notes = await window.electronAPI.db.getAll<Note>("notes");
                const source = notes.find((note) => !note.metadata?.commentSourceId);
                if (!source) {throw new Error("Source note missing");}
                const filePath = source.filePath?.replace(/advisor\.md$/, "renamed-advisor.md") ?? null;
                if (source.filePath && filePath) {
                    const moved = await window.electronAPI.fs.moveFile(source.filePath, filePath);
                    if (!moved.success) {throw new Error(moved.error);}
                }
                await window.electronAPI.db.save("notes", {
                    ...source,
                    title: "Renamed advisor",
                    filePath,
                    updatedAt: new Date(),
                });
            });
            await page.reload();
            await expect(page.getByRole("button", { name: "Comments (1)", exact: true })).toBeVisible();
            await page
                .getByRole("textbox", { name: "Note editor", exact: true })
                .getByRole("link", { name: "Review native sentence." })
                .click();
            await expect(panel).toContainText("Native reply");
            await page.screenshot({ path: testInfo.outputPath("native-comments.png") });
        } finally {
            await application.close();
            await rm(directory, { recursive: true, force: true });
        }
    });
}
