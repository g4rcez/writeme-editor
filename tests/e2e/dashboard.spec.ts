import { createNote, expect, goHome, openHome, runCommand, test } from "./fixtures";

test.describe("Dashboard", () => {
    test.beforeEach(async ({ cleanPage }) => {
        await goHome(cleanPage);
    });

    test("renders the start screen and the empty recent state", async ({ cleanPage: page }) => {
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
        await expect(page.getByRole("button", { name: "Find a note", exact: true })).toBeVisible();
        await expect(page.getByText("Find or create a note…")).toBeVisible();
        await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toBeVisible();
        await expect(page.getByText("Start with one small thought.")).toBeVisible();
        await expect(page.getByRole("link", { name: "All notes" })).toBeVisible();
    });

    test("shows the Writeme mark and where the notes live", async ({ cleanPage: page }) => {
        await expect(page.locator(".writeme-home-shell header svg")).toBeVisible();
        await expect(page.getByLabel("Current workspace")).toHaveText("Local notes");
        await expect(page.getByRole("contentinfo", { name: "Status" }).getByLabel("Workspace folder")).toHaveText("Local notes");
    });

    test("the prompt opens the notes picker", async ({ cleanPage: page }) => {
        await page.getByRole("button", { name: "Find a note", exact: true }).click();
        await expect(page.getByRole("dialog", { name: "Find a note" })).toBeVisible();
    });

    test("fits a narrow viewport without horizontal page overflow", async ({ cleanPage: page }) => {
        await page.setViewportSize({ width: 375, height: 812 });

        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
        await expect(page.getByRole("button", { name: "Find a note", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Task board" })).toBeVisible();

        const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(documentWidth).toBeLessThanOrEqual(375);
    });

    test("the start screen offers the other note types in one quiet row under the recent notes", async ({
        cleanPage: page,
    }) => {
        for (const name of ["Handwritten note", "Task board", "Import PDF", "Explore note types"]) {
            await expect(page.getByRole("main").getByRole("button", { name })).toBeVisible();
        }
        await page.getByRole("main").getByRole("button", { name: "Task board" }).click();
        await expect(page.getByRole("dialog", { name: "Create task note" })).toBeVisible();
    });

    test("the intro is one line, the block is centered and the keys are one line at a desktop size", async ({
        cleanPage: page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        const intro = page.getByRole("region", { name: "Five keys to start" });
        await expect(intro).toBeVisible();
        expect((await intro.boundingBox())?.height ?? 999).toBeLessThan(48);

        const block = page.locator(".writeme-home-shell > section");
        const shell = page.locator(".writeme-home-shell");
        const [blockBox, shellBox] = [await block.boundingBox(), await shell.boundingBox()];
        if (!blockBox || !shellBox) {throw new Error("Expected the start screen to be laid out");}
        const above = blockBox.y - shellBox.y;
        const below = shellBox.y + shellBox.height - (blockBox.y + blockBox.height);
        expect(above).toBeGreaterThan(24);
        expect(Math.abs(above - below)).toBeLessThan(Math.max(above, below) * 0.7);

        const keys = page.getByRole("region", { name: "Start with one key" });
        const boxes = await Promise.all((await keys.getByRole("button").all()).map((button) => button.boundingBox()));
        expect(new Set(boxes.map((box) => Math.round(box?.y ?? 0))).size).toBe(1);
        await expect(page.getByRole("link", { name: "All notes" })).toBeVisible();
        const heading = await page.getByRole("heading", { name: "Pick up where you left off" }).boundingBox();
        const allNotes = await page.getByRole("link", { name: "All notes" }).boundingBox();
        expect(Math.abs((heading?.y ?? 0) - (allNotes?.y ?? 999))).toBeLessThan(30);
    });

    test.describe("without a Mac", () => {
        test.use({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36" });

        test("the intro with its longer key names is one line, and wraps inside a narrower window", async ({ cleanPage: page }) => {
            await page.setViewportSize({ width: 1280, height: 900 });
            const intro = page.getByRole("region", { name: "Five keys to start" });
            await expect(intro).toContainText("Ctrl+Shift+F");
            expect((await intro.boundingBox())?.height ?? 999).toBeLessThan(48);

            await page.setViewportSize({ width: 1024, height: 900 });
            const main = await page.getByRole("main").first().boundingBox();
            const box = await intro.boundingBox();
            if (!main || !box) {throw new Error("Expected the introduction to be laid out");}
            expect(box.x).toBeGreaterThanOrEqual(main.x);
            expect(box.x + box.width).toBeLessThanOrEqual(main.x + main.width);
        });
    });

    test("the new note key and the prompt are the ways to start a note", async ({ cleanPage: page }) => {
        await page.keyboard.press("n");
        await expect(page.getByRole("dialog", { name: /Create new note/i })).toBeVisible();
    });

    test("the tab bar has one new note button", async ({ cleanPage: page }) => {
        await expect(page.locator(".writeme-tabs-bar").getByRole("button", { name: "New note" })).toHaveCount(1);
        await expect(page.locator(".writeme-app-header-actions").getByRole("button", { name: "New note" })).toHaveCount(0);
        await page.locator(".writeme-tabs-bar").getByRole("button", { name: "New note" }).click();
        await expect(page.getByRole("dialog", { name: /Create new note/i })).toBeVisible();
    });

    test("shows five recent notes and a button for more, up to nine", async ({ cleanPage: page }) => {
        for (let index = 1; index <= 7; index += 1) {
            await createNote(page, `Recent ${index}`, `Body ${index}`);
            await openHome(page);
        }
        const rows = page.getByRole("region", { name: "Pick up where you left off" }).getByRole("list").getByRole("link");
        await expect(rows).toHaveCount(5);
        await page.getByRole("button", { name: /^More notes \(2\)$/ }).click();
        await expect(rows).toHaveCount(7);
        await expect(rows.nth(6).locator("kbd")).toHaveText("7");
        await page.getByRole("button", { name: "Show fewer" }).click();
        await expect(rows).toHaveCount(5);
    });

    test("All notes link navigates to notes list", async ({ cleanPage: page }) => {
        await page.getByRole("link", { name: "All notes" }).click();
        await expect(page).toHaveURL(/\/notes$/);
        await expect(page.getByRole("heading", { name: "All notes" })).toBeVisible();
    });

    test.describe("start screen", () => {
        const intro = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Five keys to start" });

        test("shows the one-key actions, and each works with the mouse too", async ({ cleanPage: page }) => {
            const actions = page.getByRole("region", { name: "Start with one key" });
            for (const [key, label] of [
                ["n", "Write a note"],
                ["f", "Find a note by title"],
                ["g", "Search the text of notes"],
                ["t", "Today's note"],
                ["s", "Open Settings"],
            ]) {
                const button = actions.getByRole("button", { name: new RegExp(`${label}$`) });
                await expect(button).toBeVisible();
                await expect(button).toHaveAttribute("aria-keyshortcuts", key!);
            }

            await actions.getByRole("button", { name: /Write a note$/ }).click();
            await expect(page.getByRole("dialog", { name: /Create new note/i })).toBeVisible();
            await page.keyboard.press("Escape");
            await actions.getByRole("button", { name: /Search the text of notes$/ }).click();
            await expect(page.getByRole("dialog", { name: "Search text in notes" })).toBeVisible();
            await page.keyboard.press("Escape");
            await actions.getByRole("button", { name: /Open Settings$/ }).click();
            await expect(page).toHaveURL(/\/settings/);
        });

        test("a new user creates, finds and closes a note with the keys shown on the screen", async ({ cleanPage: page }) => {
            await page.keyboard.press("n");
            const dialog = page.getByRole("dialog", { name: /Create new note/i });
            await expect(dialog).toBeVisible();
            await dialog.getByTitle("Note title").fill("Key driven note");
            await page.keyboard.press("Enter");
            await expect(page).toHaveURL(/\/note\/[^/]+$/);
            await expect(page.locator(".ProseMirror").first()).toBeVisible({ timeout: 30_000 });
            await page.keyboard.type("Written without the mouse.");

            await page.keyboard.press("ControlOrMeta+k");
            const finder = page.getByRole("dialog", { name: "Find a note" });
            await finder.getByRole("combobox").fill("key driven");
            await expect(finder.getByRole("option", { name: /Key driven note/ })).toBeVisible();
            await page.keyboard.press("Escape");

            await page.locator(".ProseMirror").first().click();
            await page.keyboard.press("ControlOrMeta+w");
            await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
            await expect(page.locator("[data-tab-id]")).toHaveCount(0);

            const recent = page.getByRole("link", { name: /Key driven note/ });
            await expect(recent).toHaveAttribute("aria-keyshortcuts", "1");
            await page.keyboard.press("1");
            await expect(page).toHaveURL(/\/note\/[^/]+$/);
            await expect(page.locator(".ProseMirror").first()).toContainText("Written without the mouse.");
        });

        test("recent notes are numbered, newest first, and a number opens one", async ({ cleanPage: page }) => {
            await createNote(page, "Oldest note", "one");
            await openHome(page);
            await createNote(page, "Middle note", "two");
            await openHome(page);
            await createNote(page, "Newest note", "three");
            await openHome(page);

            const rows = page.getByRole("region", { name: "Pick up where you left off" }).getByRole("list").getByRole("link");
            await expect(rows.nth(0)).toContainText("Newest note");
            await expect(rows.nth(0).locator("kbd")).toHaveText("1");
            await expect(rows.nth(2).locator("kbd")).toHaveText("3");
            await expect(rows.nth(2)).toContainText("Oldest note");

            await page.keyboard.press("3");
            await expect(page).toHaveURL(/\/note\/[^/]+$/);
            await expect(page.getByRole("contentinfo", { name: "Status" })).toContainText("Oldest note");
        });

        test("single keys do nothing while something has focus or a dialog is open", async ({ cleanPage: page }) => {
            await page.getByRole("button", { name: "Find a note", exact: true }).first().click();
            const finder = page.getByRole("dialog", { name: "Find a note" });
            await finder.getByRole("combobox").fill("n");
            await expect(finder.getByRole("combobox")).toHaveValue("n");
            await expect(page.getByRole("dialog", { name: /Create new note/i })).toHaveCount(0);
            await page.keyboard.press("Escape");

            await page.getByRole("link", { name: "All notes" }).focus();
            await page.keyboard.press("n");
            await expect(page.getByRole("dialog", { name: /Create new note/i })).toHaveCount(0);
        });

        test("the introduction shows once, can be dismissed, and comes back from the commands", async ({ cleanPage: page }) => {
            await expect(intro(page)).toBeVisible();
            for (const text of ["notes", "text", "commands", "explorer", "sequences"]) {
                await expect(intro(page).getByText(text, { exact: true })).toBeVisible();
            }
            await expect(intro(page).locator("kbd")).toHaveCount(5);
            await expect(intro(page)).toBeInViewport();

            await intro(page).getByRole("button", { name: "Dismiss" }).click();
            await expect(intro(page)).toHaveCount(0);
            await page.reload({ waitUntil: "domcontentloaded" });
            await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
            await expect(intro(page)).toHaveCount(0);

            await runCommand(page, "Show the introduction");
            await expect(intro(page)).toBeVisible();
        });

        test("the introduction and the keys fit a narrow screen", async ({ cleanPage: page }) => {
            await page.setViewportSize({ width: 375, height: 812 });

            await expect(page.getByRole("region", { name: "Start with one key" })).toBeVisible();
            for (const button of await page.getByRole("region", { name: "Start with one key" }).getByRole("button").all()) {
                const box = await button.boundingBox();
                expect(box?.height).toBeGreaterThanOrEqual(44);
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
        });
    });
});
