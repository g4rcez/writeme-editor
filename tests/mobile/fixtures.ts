import { test as base } from "@playwright/test";
import { waitForAppInContext } from "../helpers/app-boot";

export const test = base.extend({
    context: async ({ context }, use) => {
        waitForAppInContext(context);
        // Playwright's `use` fixture callback is not a React hook.
        // oxlint-disable-next-line react-hooks/rules-of-hooks
        await use(context);
    },
});

export { expect, type Page } from "@playwright/test";
