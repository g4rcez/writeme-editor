import type { Page } from "@playwright/test";
import { createNote, expect, goHome, test } from "./fixtures";

// The slash menu closes at a space, so the query is the first word of the label.
const slash = async (page: Page, name: string) => {
    await page.keyboard.type(`/${name.split(" ").at(-1)}`);
    await page.getByRole("option", { name: new RegExp(`^${name}`) }).click();
};

const save = async (page: Page) => {
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.locator(".writeme-editor-status-bar output").first()).toHaveText("Saved", { timeout: 15_000 });
};

const contentOf = (page: Page, id: string) =>
    page.evaluate(async (noteId) => {
        const path = "/packages/editor/src/store/repositories/index.ts";
        const { repositories } = await import(path);
        return (await repositories.notes.getOne(noteId))?.content as string;
    }, id);

test.describe("toggle and column blocks", () => {
    test("builds them with slash commands and keeps them after a reload", async ({ cleanPage: page }, testInfo) => {
        await goHome(page);
        const url = await createNote(page, "Blocks");
        const id = url.split("/").pop()!;
        const editor = page.locator(`#editor-container-${id} .ProseMirror`);
        await editor.click();

        await slash(page, "Toggle");
        await page.keyboard.type("Shipping notes");
        await page.keyboard.press("Enter");
        await page.keyboard.type("Ship on Friday");
        const toggle = editor.locator(".writeme-toggle");
        const button = toggle.getByRole("button", { name: "Show or hide the content" });
        await expect(button).toHaveAttribute("aria-expanded", "true");

        // Leave the toggle, then add two columns after it.
        await editor.locator(":scope > p").last().click();
        await slash(page, "2 columns");
        await page.keyboard.type("Left side");
        await page.keyboard.press("Tab");
        await page.keyboard.type("Right side");
        const columns = editor.locator("div[data-columns] > div[data-column]");
        await expect(columns).toHaveText(["Left side", "Right side"]);
        const [left, right] = [(await columns.nth(0).boundingBox())!, (await columns.nth(1).boundingBox())!];
        expect(right.x).toBeGreaterThan(left.x + left.width);
        expect(Math.abs(right.y - left.y)).toBeLessThan(2);
        await page.screenshot({ path: testInfo.outputPath("blocks.png") });

        await button.click();
        await expect(toggle.getByText("Ship on Friday")).toBeHidden();
        await save(page);
        const saved = await contentOf(page, id);
        expect(saved).toContain("<details>\n<summary>Shipping notes</summary>\n\nShip on Friday\n\n</details>");
        expect(saved).toContain('<div data-columns="2">\n\n<div data-column>\n\nLeft side\n\n</div>');

        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(button).toHaveAttribute("aria-expanded", "false", { timeout: 30_000 });
        await expect(toggle.getByText("Ship on Friday")).toBeHidden();
        await expect(columns).toHaveText(["Left side", "Right side"]);
        await button.click();
        await expect(toggle.getByText("Ship on Friday")).toBeVisible();

        await page.setViewportSize({ width: 500, height: 900 });
        await expect
            .poll(async () => (await columns.nth(1).boundingBox())!.y - (await columns.nth(0).boundingBox())!.y)
            .toBeGreaterThan(10);
    });

    test("removes an empty column and unwraps an emptied toggle title", async ({ cleanPage: page }) => {
        await goHome(page);
        const url = await createNote(page, "Unwrap");
        const editor = page.locator(`#editor-container-${url.split("/").pop()} .ProseMirror`);
        await editor.click();

        await slash(page, "2 columns");
        await page.keyboard.type("Kept");
        await page.keyboard.press("Tab");
        await page.keyboard.press("Backspace");
        await expect(editor.locator("div[data-columns]")).toHaveCount(0);
        await expect(editor.locator("p").first()).toHaveText("Kept");

        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.press("Backspace");
        await slash(page, "Toggle");
        await page.keyboard.type("Title");
        for (let step = 0; step < "Title".length; step++) {await page.keyboard.press("ArrowLeft");}
        // The editor reads the caret a moment after the arrow keys move it.
        await expect.poll(() => page.evaluate(() => window.getSelection()?.anchorOffset)).toBe(0);
        await page.waitForTimeout(100);
        await page.keyboard.press("Backspace");
        await expect(editor.locator(".writeme-toggle")).toHaveCount(0);
        await expect(editor.locator("p").first()).toHaveText("Title");
    });
});
