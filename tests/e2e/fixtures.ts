import { test as base, expect, type Page } from "@playwright/test";

/**
 * The app's entry is a dynamic import, so `DOMContentLoaded` and `load` come before any app code has run. This keeps a
 * `goto` or `reload` meaning "the app is on screen", so assertions after it do not have to cover the boot.
 */
const appIsOnScreen = (): boolean => {
    const root = document.getElementById("root");
    return !root || (root.childElementCount > 0 && !root.querySelector('[aria-label="Loading Writeme"]'));
};

const waitForAppAfterLoad = (page: Page): void => {
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);
    // only a caller that asks for "commit" wants to see the boot itself
    const wantsApp = (waitUntil: string | undefined) => waitUntil !== "commit";
    const booted = () => page.waitForFunction(appIsOnScreen, undefined, { timeout: 30_000 });
    page.goto = async (url, options) => {
        const response = await goto(url, options);
        if (wantsApp(options?.waitUntil)) {await booted();}
        return response;
    };
    page.reload = async (options) => {
        const response = await reload(options);
        if (wantsApp(options?.waitUntil)) {await booted();}
        return response;
    };
};

export const test = base.extend<{ cleanPage: Page }>({
    context: async ({ context }, use) => {
        context.on("page", waitForAppAfterLoad);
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

export { expect };
