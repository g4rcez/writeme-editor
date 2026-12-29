import { expect, test, type Page } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { currentBuild, launchMeasured, waitForQuiescence } from "../helpers/memory-harness";

/**
 * A folder workspace starts from titles only. These are the flows that read a note's content afterwards, and the ones
 * that save a note taken from a list: none of them may show it empty or empty its file.
 */

const ALPHA = "# Alpha\n\nThe marmalade paragraph of alpha.\n";
const BETA = "# Beta\n\nBeta links to [[alpha]] and mentions pelican.\n";
const GAMMA = "# Gamma\n\nThe gamma body must survive.\n";

const editor = (page: Page) => page.getByRole("textbox", { name: "Note editor", exact: true });

const home = (page: Page) =>
    expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({ timeout: 60_000 });

const noteId = (page: Page, file: string) =>
    page.evaluate(async (filePath) => {
        const notes = await window.electronAPI.db.getAll<{ id: string; filePath: string }>("notes");
        return notes.find((note) => note.filePath === filePath)!.id;
    }, file);

test("a folder workspace starts from titles and reads content when it is needed", async () => {
    test.setTimeout(3 * 60_000);
    const root = await mkdtemp(path.join(tmpdir(), "writeme-titles-"));
    const workspace = path.join(root, "workspace");
    const files = {
        alpha: path.join(workspace, "alpha.md"),
        beta: path.join(workspace, "beta.md"),
        gamma: path.join(workspace, "gamma.md"),
    };
    await mkdir(workspace, { recursive: true });
    await writeFile(files.alpha, ALPHA);
    await writeFile(files.beta, BETA);
    await writeFile(files.gamma, GAMMA);
    const build = currentBuild();

    const seed = await launchMeasured(build, workspace);
    let session: Awaited<ReturnType<typeof launchMeasured>> | undefined;
    try {
        await home(seed.page);
        await seed.page.evaluate(async (directory) => {
            await window.electronAPI.db.save("settings", {
                id: "directory",
                name: "directory",
                value: JSON.stringify(directory),
                type: "setting",
                createdAt: new Date(),
                updatedAt: new Date(),
            });
        }, workspace);
        await seed.close();
        // indexes the files
        const index = await launchMeasured(build, workspace, seed.userData);
        await home(index.page);
        await waitForQuiescence(index.app);
        // a favorite that no editor has opened
        await index.page.evaluate(async (id) => {
            const row = await window.electronAPI.db.get<Record<string, unknown> & { id: string }>("notes", id);
            const defined = Object.fromEntries(Object.entries(row!).filter(([, value]) => value !== null));
            await window.electronAPI.db.save("notes", { ...defined, id, favorite: true });
        }, await noteId(index.page, files.gamma));
        await index.close();

        session = await launchMeasured(build, workspace, seed.userData);
        const { app, page } = session;
        const errors: Array<string> = [];
        page.on("pageerror", (error) => errors.push(error.message));
        // the default window is too short for the sidebar's list
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1400, 1000));
        await home(page);

        await test.step("previews a note that was not opened", async () => {
            await page.keyboard.press("ControlOrMeta+k");
            const notes = page.getByRole("dialog", { name: "Find a note" });
            await notes.getByRole("combobox").fill("alpha");
            await expect(notes.getByText("The marmalade paragraph of alpha.", { exact: false }).first()).toBeVisible();
            await page.keyboard.press("Escape");
        });

        const ids = {
            alpha: await noteId(page, files.alpha),
            beta: await noteId(page, files.beta),
            gamma: await noteId(page, files.gamma),
        };

        await test.step("saves a note from a list, without opening it and without changing its file", async () => {
            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("f");
            await page.keyboard.press("s");
            const favorites = page.getByRole("dialog", { name: "Favorites" });
            await expect(favorites.getByRole("option", { name: /gamma/i })).toBeVisible();
            await page.keyboard.press("Alt+f");
            await expect
                .poll(() =>
                    page.evaluate(async (id) => {
                        const note = await window.electronAPI.db.get<{ favorite: number | boolean }>("notes", id);
                        return Boolean(note?.favorite);
                    }, ids.gamma),
                )
                .toBe(false);
            expect(await readFile(files.gamma, "utf8")).toBe(GAMMA);
            await page.keyboard.press("Escape");
            await expect(favorites).toBeHidden();
        });

        await test.step("opens a listed note with its content", async () => {
            await page.evaluate((id) => {
                window.location.hash = `/note/${id}`;
            }, ids.alpha);
            await expect(editor(page)).toContainText("The marmalade paragraph of alpha.");
            expect(await readFile(files.alpha, "utf8")).toBe(ALPHA);
        });

        await test.step("finds backlinks in notes that were not opened", async () => {
            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("f");
            await page.keyboard.press("l");
            const links = page.getByRole("dialog", { name: "Links and backlinks" });
            await expect(links.getByText("Links to this note")).toBeVisible({ timeout: 30_000 });
            await expect(links.getByRole("option", { name: /beta/i })).toBeVisible({ timeout: 30_000 });
            await page.keyboard.press("Escape");
        });

        await test.step("searches the text of notes", async () => {
            // a reload starts from titles again
            await page.reload();
            await expect(editor(page)).toContainText("The marmalade paragraph of alpha.", { timeout: 60_000 });
            await page.keyboard.press("ControlOrMeta+Shift+f");
            const search = page.getByRole("dialog", { name: "Search text in notes" });
            await search.getByRole("combobox").fill("pelican");
            await expect(search.getByRole("option", { name: /beta/i }).first()).toBeVisible({ timeout: 30_000 });
            await page.keyboard.press("Escape");
        });

        await test.step("opens a quick note window", async () => {
            const opened = app.waitForEvent("window");
            await page.evaluate(() => window.electronAPI.app.openQuickNote());
            const quick = await opened;
            quick.on("pageerror", (error) => errors.push(error.message));
            await expect(quick.getByText("Press Esc to close")).toBeVisible({ timeout: 60_000 });
            await expect(editor(quick)).toBeVisible();
            await quick.close();
        });

        await test.step("leaves every file as it was", async () => {
            // these two were never in an editor, so not a byte may differ
            expect(await readFile(files.beta, "utf8")).toBe(BETA);
            expect(await readFile(files.gamma, "utf8")).toBe(GAMMA);
            // alpha was open, with its context panel: viewing a note must not write it either
            expect(await readFile(files.alpha, "utf8")).toBe(ALPHA);
        });

        expect(errors).toEqual([]);
    } finally {
        await session?.close();
        await rm(root, { recursive: true, force: true });
        await rm(seed.userData, { recursive: true, force: true });
    }
});
