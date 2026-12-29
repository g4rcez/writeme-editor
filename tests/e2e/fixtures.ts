import { test as base, expect, type Page } from "@playwright/test";
import { waitForAppInContext } from "../helpers/app-boot";

export const test = base.extend<{ cleanPage: Page }>({
    context: async ({ context }, use) => {
        waitForAppInContext(context);
        // Playwright's `use` fixture callback is not a React hook.
        // oxlint-disable-next-line react-hooks/rules-of-hooks
        await use(context);
    },
    cleanPage: async ({ page }, use) => {
        // Playwright's `use` fixture callback is not a React hook.
        // oxlint-disable-next-line react-hooks/rules-of-hooks
        await use(page);
    },
});

export const goHome = async (page: Page) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({ timeout: 30_000 });
};

export const createNote = async (page: Page, title: string, content = ""): Promise<string> => {
    const previousUrl = page.url();
    await page
        .getByRole("main")
        .getByRole("button", { name: /^New note/ })
        .first()
        .click();
    const dialog = page.getByRole("dialog", { name: /Create new note/i });
    await dialog.getByTitle("Note title").fill(title);
    await dialog.getByRole("button", { name: /^Create/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL((url) => /\/note\/[^/]+$/.test(url.pathname) && url.href !== previousUrl);
    const noteId = new URL(page.url()).pathname.slice("/note/".length);
    const editor = page.locator(`#editor-container-${noteId} .ProseMirror`);
    await expect(editor).toBeVisible({ timeout: 30_000 });
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await expect(editor).toHaveAttribute("aria-busy", "false");

    if (content) {
        await editor.fill(content);
        const saveStatus = page.locator(".writeme-editor-status-bar output").first();
        await expect(saveStatus).toHaveText("Unsaved changes");
        await editor.press("ControlOrMeta+s");
        await expect(saveStatus).toHaveText("Saved", { timeout: 15_000 });
    }

    return page.url();
};

/** Runs a command from the command palette, as the status line "Commands" button or Ctrl/Cmd+Shift+P does. */
export const runCommand = async (page: Page, title: string): Promise<void> => {
    await page.getByRole("contentinfo", { name: "Status" }).getByRole("button", { name: "Commands", exact: true }).click();
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.getByRole("combobox").fill(title);
    await palette.getByRole("option", { name: new RegExp(`^${title.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}`) }).first().click();
    await expect(palette).toBeHidden();
};

/** Goes to the home page with the key sequence, without reloading the app. A page that is not loaded yet is loaded. */
export const openHome = async (page: Page): Promise<void> => {
    if (page.url() === "about:blank") {
        await goHome(page);
        return;
    }
    await page.keyboard.press("ControlOrMeta+;");
    await page.keyboard.press("g");
    await page.keyboard.press("h");
    await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
};

const explorerButton = (page: Page) =>
    page.getByRole("contentinfo", { name: "Status" }).getByRole("button", { name: "Explorer", exact: true });

/** Opens the sidebar with the file tree, with the status line button that every width has, if it is not open yet. A first run starts open. */
export const openExplorer = async (page: Page): Promise<void> => {
    const panel = page.locator(".writeme-explorer-panel--open");
    if ((await panel.count()) === 0) {await explorerButton(page).click();}
    await expect(panel).toBeVisible();
};

/** Hides the sidebar with the file tree, if it is open: Escape for a drawer that covers the page, else the status line button. */
export const closeExplorer = async (page: Page): Promise<void> => {
    const panel = page.locator(".writeme-explorer-panel--open");
    if ((await panel.count()) > 0) {
        if ((await page.locator(".writeme-explorer-backdrop").count()) > 0) {await page.keyboard.press("Escape");}
        else {await explorerButton(page).click();}
    }
    await expect(panel).toHaveCount(0);
};

/** Shows the open note as Markdown or as formatted text. */
export const setEditorMode = async (page: Page, mode: "markdown" | "formatted"): Promise<void> => {
    await runCommand(page, mode === "markdown" ? "Edit as Markdown" : "Edit as formatted text");
};

/** Opens the open note again in a split on the right, the way the "Split right" command does. */
export const splitRight = async (page: Page): Promise<void> => {
    await runCommand(page, "Split right");
};

export { expect };
