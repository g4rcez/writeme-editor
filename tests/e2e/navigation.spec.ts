import { closeExplorer, createNote, expect, goHome, openExplorer, test } from "./fixtures";

test.describe("Navigation", () => {
    test("All notes link goes to notes list", async ({ cleanPage: page }) => {
        await goHome(page);
        await page.getByRole("link", { name: "All notes" }).click();
        await expect(page).toHaveURL(/\/notes$/);
        await expect(page.getByRole("heading", { name: "All notes" })).toBeVisible();
    });

    test("direct URLs render core pages", async ({ cleanPage: page }) => {
        await page.goto("/settings", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "Quick Settings" })).toBeVisible();

        await page.goto("/tags", { waitUntil: "domcontentloaded" });
        await expect(page).toHaveURL(/\/tags$/);
        await expect(page.getByRole("heading", { name: "Tags Graph", exact: true })).toBeVisible();

        await page.goto("/read-it-later", { waitUntil: "domcontentloaded" });
        await expect(page).toHaveURL(/\/read-it-later$/);
        await expect(page.getByRole("heading", { name: "Read It Later", exact: true })).toBeVisible();
    });

    test("Read It Later saves a video and moves it between sections", async ({ cleanPage: page }) => {
        await page.goto("/read-it-later", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "Read It Later", exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Save a link or video" }).click();

        const dialog = page.getByRole("dialog", { name: /Read it later/i });
        await dialog.getByPlaceholder("https://example.com").fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
        await dialog.getByRole("button", { name: "Create Note" }).click();
        await expect(page).toHaveURL(/\/note\/[^/]+$/);

        await page.goto("/read-it-later", { waitUntil: "domcontentloaded" });
        const savedItem = page.getByRole("link", { name: "YouTube video", exact: true });
        await expect(savedItem).toBeVisible();
        await page.getByRole("button", { name: "Mark YouTube video read" }).click();
        await expect(page.getByText("Read", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Move to Later" }).click();
        await expect(savedItem).toHaveCount(0);

        await page.getByRole("tab", { name: /Later/ }).click();
        await expect(savedItem).toBeVisible();
    });

    test("create-note dialog closes on Escape", async ({ cleanPage: page }) => {
        await goHome(page);
        await page
            .getByRole("main")
            .getByRole("button", { name: /^New note/ })
            .first()
            .click();
        const dialog = page.getByRole("dialog", { name: /Create new note/i });
        await expect(dialog).toBeVisible();

        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
    });

    test("global ⌘N opens the create note dialog from any page", async ({ cleanPage: page }) => {
        await page.goto("/settings", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "Quick Settings" })).toBeVisible();

        await page.keyboard.press("ControlOrMeta+n");
        await expect(page.getByRole("dialog", { name: /Create new note/i })).toBeVisible();
    });
    test("constrains explorer resizing to the available desktop width", async ({ cleanPage: page }) => {
        await goHome(page);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.setViewportSize({ width: 1000, height: 800 });
        await openExplorer(page);

        const resizeHandle = page.getByRole("separator", { name: "Resize the explorer" });
        await expect(resizeHandle).toHaveAttribute("aria-valuemax", "400");
        const panel = page.locator(".writeme-explorer-panel--open");
        const panelBounds = await panel.boundingBox();
        const bounds = await resizeHandle.boundingBox();
        if (!bounds || !panelBounds) {throw new Error("Resize handle has no visible bounds.");}

        const startX = bounds.x + bounds.width / 2;
        const pointerY = bounds.y + Math.min(bounds.height / 2, 400);
        await page.mouse.move(startX, pointerY);
        await page.mouse.down();
        await page.mouse.move(panelBounds.x + 400, pointerY, { steps: 4 });
        await page.mouse.up();
        await expect(resizeHandle).toHaveAttribute("aria-valuenow", "400");

        await page.setViewportSize({ width: 960, height: 800 });
        await expect(resizeHandle).toHaveAttribute("aria-valuemax", "384");
        const maxTransitionDuration = await panel.evaluate((element) =>
            Math.max(
                ...getComputedStyle(element)
                    .transitionDuration.split(",")
                    .map((duration) => Number.parseFloat(duration)),
            ),
        );
        expect(maxTransitionDuration).toBeLessThanOrEqual(0.001);
        await expect(panel).toHaveCSS("width", "384px");
    });

    test("the explorer resizes with the arrow keys", async ({ cleanPage: page }) => {
        await goHome(page);
        await page.setViewportSize({ width: 1280, height: 800 });
        await openExplorer(page);

        const resizeHandle = page.getByRole("separator", { name: "Resize the explorer" });
        const before = Number(await resizeHandle.getAttribute("aria-valuenow"));
        await resizeHandle.focus();
        await page.keyboard.press("ArrowRight");
        await expect(resizeHandle).toHaveAttribute("aria-valuenow", String(before + 16));
        await page.keyboard.press("ArrowLeft");
        await expect(resizeHandle).toHaveAttribute("aria-valuenow", String(before));
    });

    test("opens the explorer as an in-bounds drawer in a narrow window, and docks it again when it is wide", async ({
        cleanPage: page,
    }) => {
        await goHome(page);
        await page.setViewportSize({ width: 375, height: 812 });
        await expect(page.locator(".writeme-explorer-panel--closed")).toHaveCount(1);
        await openExplorer(page);

        const explorer = page.locator(".writeme-explorer-panel--open");
        const bounds = await explorer.boundingBox();
        if (!bounds) {throw new Error("Mobile explorer has no visible bounds.");}
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(375);

        const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(documentWidth).toBeLessThanOrEqual(375);

        await page.getByRole("button", { name: "Close the explorer" }).click({ position: { x: 360, y: 5 } });
        await expect(page.locator(".writeme-explorer-panel--open")).toHaveCount(0);

        await page.setViewportSize({ width: 812, height: 375 });
        await openExplorer(page);
        const landscapeBounds = await explorer.boundingBox();
        if (!landscapeBounds) {throw new Error("Landscape explorer has no visible bounds.");}
        expect(landscapeBounds.x).toBeGreaterThanOrEqual(0);
        expect(landscapeBounds.x + landscapeBounds.width).toBeLessThanOrEqual(812);
        await expect(page.getByRole("button", { name: "Close the explorer" })).toHaveCount(0);

        const landscapeDocumentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(landscapeDocumentWidth).toBeLessThanOrEqual(812);
    });

    test("Ctrl/Cmd+B makes text bold in a formatted note and leaves the sidebar as it was", async ({ cleanPage: page }) => {
        await goHome(page);
        await createNote(page, "Bold shortcut", "plain words");
        const explorer = page.locator(".writeme-explorer-panel");
        await expect(explorer).toHaveClass(/writeme-explorer-panel--open/);

        const editor = page.locator(".ProseMirror").first();
        await editor.click();
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.press("ControlOrMeta+b");

        await expect(editor.locator("strong")).toHaveText("plain words");
        await expect(explorer).toHaveClass(/writeme-explorer-panel--open/);
    });

    test("the sidebar is open on a first run, Ctrl/Cmd+B hides it when no editor handles it, and it remembers that", async ({
        cleanPage: page,
    }) => {
        await goHome(page);
        const explorer = page.locator(".writeme-explorer-panel");
        await expect(explorer).toHaveClass(/writeme-explorer-panel--open/);

        await page.keyboard.press("ControlOrMeta+b");
        await expect(explorer).toHaveClass(/writeme-explorer-panel--closed/);
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.locator(".writeme-explorer-panel")).toHaveClass(/writeme-explorer-panel--closed/);
        await page.keyboard.press("ControlOrMeta+b");
        await expect(page.locator(".writeme-explorer-panel")).toHaveClass(/writeme-explorer-panel--open/);
    });

    test("opening the explorer moves focus into it and Escape gives it back to the note, keeping it open", async ({
        cleanPage: page,
    }) => {
        await goHome(page);
        await createNote(page, "Focus return", "caret stays here");
        await closeExplorer(page);
        const editor = page.locator(".ProseMirror").first();
        await editor.click();
        await page.keyboard.press("End");

        await page.keyboard.press("ControlOrMeta+;");
        await page.keyboard.press("e");
        const explorer = page.getByRole("complementary", { name: "Explorer" });
        await expect(explorer).toBeVisible();
        await expect(explorer.locator(":focus")).toHaveCount(1);

        await page.keyboard.press("Escape");
        await expect(editor).toBeFocused();
        await expect(explorer).toBeVisible();
        await page.keyboard.type("!");
        await expect(editor).toContainText("caret stays here!");
    });

    test("an open sidebar does not take the focus from the note", async ({ cleanPage: page }) => {
        await goHome(page);
        await createNote(page, "Focus stays", "typing starts here");
        const editor = page.locator(".ProseMirror").first();
        await expect(page.locator(".writeme-explorer-panel--open")).toBeVisible();

        await editor.click();
        await page.keyboard.press("End");
        await page.keyboard.type("!");

        await expect(editor).toContainText("typing starts here!");
    });
});
