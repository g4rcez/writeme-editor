import { closeExplorer, createNote, expect, goHome, openExplorer, test } from "./fixtures";

// The workspace chrome: the sidebar with the pages and the file tree at the left edge, open on a first run, the status line with its
// buttons, and the settings page with its own list of sections.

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
        await expect(explorer).toHaveAttribute("aria-pressed", "true");
        await expect(panel).toBeVisible();
        await expect(panel).toHaveCSS("border-right-style", "solid");
        await explorer.click();
        await expect(explorer).toHaveAttribute("aria-pressed", "false");
        await expect(panel).toBeHidden();
        await explorer.click();
        await expect(explorer).toHaveAttribute("aria-pressed", "true");
        await expect(panel).toBeVisible();

        await status.getByRole("button", { name: "Notes", exact: true }).click();
        await expect(page.getByRole("dialog", { name: "Find a note" })).toBeVisible();
        await page.keyboard.press("Escape");
        await status.getByRole("button", { name: "Commands", exact: true }).click();
        await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
        await page.keyboard.press("Escape");

        await page.emulateMedia({ media: "print" });
        await expect(status).toBeHidden();
        await expect(panel).toBeHidden();
        await expect(page.getByRole("navigation", { name: "Workspace" })).toBeHidden();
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

test("a first run has the sidebar at the left with the pages, and it reaches the settings", async ({
    cleanPage: page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await goHome(page);

    const panel = page.getByRole("complementary", { name: "Explorer" });
    const sidebar = panel.getByRole("navigation", { name: "Workspace" });
    const main = page.getByRole("main").first();
    await expect(sidebar).toBeVisible();
    for (const name of ["Home", "Today", "Open tasks", "All notes", "Views", "Groups", "Settings"]) {
        await expect(sidebar.getByRole("button", { name, exact: true })).toBeVisible();
    }
    await expect(sidebar.getByRole("button", { name: "Search notes", exact: true })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: "New note", exact: true })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
    const [panelBox, mainBox] = await Promise.all([panel.boundingBox(), main.boundingBox()]);
    if (!panelBox || !mainBox) {throw new Error("The sidebar and the page need a box.");}
    expect(panelBox.x).toBe(0);
    expect(mainBox.x).toBeGreaterThanOrEqual(panelBox.x + panelBox.width);

    await sidebar.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(sidebar.getByRole("button", { name: "Settings", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(panel).toBeVisible();

    await sidebar.getByRole("button", { name: "Open tasks", exact: true }).click();
    await expect(page).toHaveURL(/\/tasks/);
    await sidebar.getByRole("button", { name: "Home", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
});

test("the arrow keys walk down the sidebar rows, and a section folds from its title", async ({ cleanPage: page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await goHome(page);
    const sidebar = page.getByRole("navigation", { name: "Workspace" });

    await sidebar.getByRole("button", { name: "Home", exact: true }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(sidebar.getByRole("button", { name: "Today", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(sidebar.getByRole("button", { name: "Open tasks", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(sidebar.getByRole("button", { name: "Today", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/today/);

    const title = sidebar.getByRole("button", { name: "Workspace", exact: true });
    const views = sidebar.getByRole("button", { name: "Views", exact: true });
    await title.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(title).toHaveAttribute("aria-expanded", "false");
    await expect(views).toBeHidden();
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(sidebar.getByRole("button", { name: "Workspace", exact: true })).toHaveAttribute("aria-expanded", "false");
    await sidebar.getByRole("button", { name: "Workspace", exact: true }).click();
    await expect(views).toBeVisible();
});

test("the sidebar hides and shows, and a reload keeps the choice", async ({ cleanPage: page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await goHome(page);
    const sidebar = page.getByRole("navigation", { name: "Workspace" });
    const explorer = page.getByRole("contentinfo", { name: "Status" }).getByRole("button", { name: "Explorer", exact: true });
    const panel = page.locator(".writeme-explorer-panel");

    await expect(explorer).toHaveAttribute("aria-pressed", "true");
    await sidebar.getByRole("button", { name: "Hide the sidebar", exact: true }).click();
    await expect(panel).toHaveClass(/writeme-explorer-panel--closed/);
    await expect(sidebar).toBeHidden();

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(panel).toHaveClass(/writeme-explorer-panel--closed/);
    await explorer.click();
    await expect(panel).toHaveClass(/writeme-explorer-panel--open/);
    await expect(sidebar).toBeVisible();
});

test("the notes of the explorer are filtered, renamed and moved to the Trash from the keyboard", async ({ cleanPage: page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await goHome(page);
    await createNote(page, "Alpha plan");
    await createNote(page, "Beta plan");
    const list = page.getByRole("complementary", { name: "Explorer" }).getByRole("list", { name: "Notes" });
    const alpha = list.getByRole("button", { name: /^Alpha plan/ });
    const beta = list.getByRole("button", { name: /^Beta plan/ });
    const filter = page.getByPlaceholder("Search notes…");

    await beta.focus();
    await page.keyboard.type("alpha");
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue("alpha");
    await expect(beta).toHaveCount(0);
    await page.keyboard.press("ArrowDown");
    await expect(alpha).toBeFocused();
    await expect(page.getByRole("textbox", { name: "Note title" })).toHaveValue("Beta plan");

    await page.keyboard.press("F2");
    const rename = page.getByRole("dialog", { name: "Rename note" });
    await rename.getByRole("textbox").fill("Alpha renamed");
    await page.keyboard.press("Enter");
    const renamed = list.getByRole("button", { name: /^Alpha renamed/ });
    await expect(renamed).toBeVisible();

    await filter.focus();
    await page.keyboard.press("Escape");
    await expect(filter).toHaveValue("");
    await expect(beta).toBeVisible();

    await beta.focus();
    await page.keyboard.press("ArrowDown");
    await expect(renamed).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(beta).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Delete");
    await page.getByRole("button", { name: "Move to Trash", exact: true }).click();
    await expect(renamed).toHaveCount(0);
    await expect(beta).toBeVisible();
});

test("the group key adds the open note to a group", async ({ cleanPage: page }) => {
    await goHome(page);
    await createNote(page, "Grouped by key");
    await page.keyboard.press("ControlOrMeta+;");
    await page.keyboard.press("m");
    await page.keyboard.press("g");
    await expect(page.getByRole("dialog", { name: /group/i })).toBeVisible();
});

test("in a narrow window the sidebar is a drawer that reaches the settings", async ({ cleanPage: page }) => {
    await page.setViewportSize({ width: 700, height: 900 });
    await goHome(page);

    await expect(page.locator(".writeme-explorer-panel--open")).toHaveCount(0);
    await openExplorer(page);
    const drawer = page.getByRole("complementary", { name: "Explorer" });
    await drawer.getByRole("button", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/settings/);

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.getByRole("navigation", { name: "Workspace" })).toBeVisible();
    await closeExplorer(page);
    await openExplorer(page);
});
