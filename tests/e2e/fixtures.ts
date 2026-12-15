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
    await palette.getByRole("option", { name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).first().click();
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

/** Opens the explorer on the right, with the status line button, if it is not open yet. */
export const openExplorer = async (page: Page): Promise<void> => {
    const panel = page.locator(".writeme-explorer-panel--open");
    if ((await panel.count()) === 0) {
        await page.getByRole("contentinfo", { name: "Status" }).getByRole("button", { name: "Explorer", exact: true }).click();
    }
    await expect(panel).toBeVisible();
};

/** Shows the open note as Markdown or as formatted text. */
export const setEditorMode = async (page: Page, mode: "markdown" | "formatted"): Promise<void> => {
    await runCommand(page, mode === "markdown" ? "Edit as Markdown" : "Edit as formatted text");
};

/** Opens the editor panes (or goes back to one), the way the "Split the editor" command does. */
export const togglePaneMode = async (page: Page): Promise<void> => {
    await runCommand(page, "Split the editor");
};

export { expect };
