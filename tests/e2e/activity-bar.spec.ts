import { createNote, expect, goHome, test } from "./fixtures";

// The activity bar is gone. These checks cover what replaced it: the status line with its buttons, the explorer on the
// right, and the settings page with its own list of sections.

for (const theme of ["dark", "light"] as const) {
    test(`keeps the status line and the explorer controls working (${theme})`, async ({ cleanPage: page }) => {
        await page.goto("/settings/appearance");
        await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
        await page.getByRole("main", { name: "Settings" }).getByRole("combobox").selectOption(theme);
        await goHome(page);
        await createNote(page, "Status line note", "Some words to count here.");

        const status = page.getByRole("contentinfo", { name: "Status" });
        await expect(status).toBeVisible();
        await expect(status).toContainText("Local note");
        await expect(status.getByRole("status", { name: "Note save status" }).or(status.locator("output"))).toContainText("Saved");
        await expect(status).toContainText("words");

        const explorer = status.getByRole("button", { name: "Explorer", exact: true });
        const panel = page.getByRole("complementary", { name: "Explorer", includeHidden: true });
        await expect(explorer).toHaveAttribute("aria-pressed", "false");
        await expect(panel).toBeHidden();
        await explorer.click();
        await expect(explorer).toHaveAttribute("aria-pressed", "true");
        await expect(panel).toBeVisible();
        await expect(panel).toHaveCSS("border-left-style", "solid");
        await explorer.click();
        await expect(explorer).toHaveAttribute("aria-pressed", "false");
        await expect(panel).toBeHidden();

        await status.getByRole("button", { name: "Notes", exact: true }).click();
        await expect(page.getByRole("dialog", { name: "Find a note" })).toBeVisible();
        await page.keyboard.press("Escape");
        await status.getByRole("button", { name: "Commands", exact: true }).click();
        await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
        await page.keyboard.press("Escape");

        await page.emulateMedia({ media: "print" });
        await expect(status).toBeHidden();
        await expect(panel).toBeHidden();
    });

    test(`keeps the settings pages and the tabs bar in place (${theme})`, async ({ cleanPage: page }) => {
        await page.goto("/settings/appearance");
        await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
        await page.getByRole("main", { name: "Settings" }).getByRole("combobox").selectOption(theme);
        const shells = page.locator(".writeme-settings-shell");
        await expect(shells.first()).toBeVisible();
        for (const shell of await shells.all()) {
            await expect(shell).toHaveCSS("min-height", "100%");
        }
        await goHome(page);
        await expect(page.locator(".writeme-home-shell")).toHaveCSS("min-height", "100%");

        const status = page.getByRole("contentinfo", { name: "Status" });
        for (const width of [639, 640, 959, 960]) {
            await page.setViewportSize({ width, height: 900 });
            await expect(page.locator(".writeme-app-header")).toBeVisible();
            await expect(status.getByRole("button", { name: "Notes", exact: true })).toBeVisible();
            await expect(status.getByRole("button", { name: "Explorer", exact: true })).toBeVisible();
        }

        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(page.locator(".writeme-explorer-panel")).toHaveCSS("transition-duration", "1e-05s");
        await page.emulateMedia({ media: "print" });
        await expect(page.locator(".writeme-app-header")).toHaveCSS("display", "none");
    });
}

test("the settings page lists its sections beside the page, and each one opens", async ({ cleanPage: page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/settings/quick");

    const nav = page.getByRole("navigation", { name: "Settings sections" });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "Quick settings" })).toHaveAttribute("aria-current", "page");
    await nav.getByRole("link", { name: "Appearance" }).click();
    await expect(page).toHaveURL(/\/settings\/appearance/);
    await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Appearance" })).toHaveAttribute("aria-current", "page");
});

test.describe("touch screens", () => {
    test.use({ hasTouch: true });

    test("keeps the status line buttons large enough for a finger", async ({ cleanPage: page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await goHome(page);
        expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);

        const status = page.getByRole("contentinfo", { name: "Status" });
        for (const name of ["Notes", "Commands", "Explorer"]) {
            const button = status.getByRole("button", { name, exact: true });
            const box = await button.boundingBox();
            expect(box?.width, name).toBeGreaterThanOrEqual(44);
            expect(box?.height, name).toBeGreaterThanOrEqual(44);
        }
        await status.getByRole("button", { name: "Explorer", exact: true }).tap();
        await expect(page.getByRole("complementary", { name: "Explorer" })).toBeVisible();
    });
});
