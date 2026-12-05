import type { BrowserContext, Page } from "@playwright/test";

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

/** Applies the wait to every page that the context opens. */
export const waitForAppInContext = (context: BrowserContext): void => {
    context.on("page", waitForAppAfterLoad);
};
