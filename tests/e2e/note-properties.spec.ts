import type { Page } from "@playwright/test";
import { createNote, expect, goHome, test } from "./fixtures";

const addProperty = async (page: Page, name: string, type: string) => {
    await page.getByLabel("New property name").fill(name);
    await page.getByLabel("New property type").selectOption({ label: type });
    await page.getByRole("button", { name: "Add property" }).click();
    await expect(page.getByLabel(`${name} value`)).toBeVisible();
};

test.describe("note properties", () => {
    test("edits typed properties as plain frontmatter", async ({ cleanPage: page }, testInfo) => {
        await goHome(page);
        const duneUrl = await createNote(page, "Dune");
        await goHome(page);
        await createNote(page, "Reading log", "Some notes");

        await page.getByRole("button", { name: "Add frontmatter", exact: true }).click();
        await expect(page.getByLabel("New property name")).toBeFocused();

        await addProperty(page, "rating", "Number");
        await page.getByLabel("rating value").pressSequentially("4.5");
        await expect(page.getByLabel("rating value")).toHaveValue("4.5");
        await addProperty(page, "done", "Checkbox");
        await page.getByLabel("done value").check();
        await addProperty(page, "due", "Date");
        await page.getByLabel("due value").fill("2026-12-20");
        await addProperty(page, "status", "Select");
        await page.getByLabel("status choices").fill("reading, finished");
        await page.getByLabel("status choices").press("Enter");
        await page.getByLabel("status value").selectOption("finished");
        await addProperty(page, "book", "Link to note");
        await page.getByLabel("book value").fill("Dune");

        const saveStatus = page.locator(".writeme-editor-status-bar output").first();
        await page.keyboard.press("ControlOrMeta+s");
        await expect(saveStatus).toHaveText("Saved", { timeout: 15_000 });
        await page.reload({ waitUntil: "domcontentloaded" });

        await expect(page.getByLabel("rating value")).toHaveValue("4.5", { timeout: 30_000 });
        await expect(page.getByLabel("done value")).toBeChecked();
        await expect(page.getByLabel("due value")).toHaveValue("2026-12-20");
        await expect(page.getByLabel("status value")).toHaveValue("finished");
        await expect(page.getByLabel("book value")).toHaveValue("Dune");

        await page.screenshot({ path: testInfo.outputPath("properties.png") });

        await page.getByRole("button", { name: "Source" }).click();
        const source = page.locator(".ProseMirror .code-content-renderer");
        await expect(source).toContainText("rating: 4.5");
        await expect(source).toContainText("done: true");
        await expect(source).toContainText("due: 2026-12-20");
        await expect(source).toContainText("status: finished");
        await expect(source).toContainText('book: "[[Dune]]"');

        await page.getByRole("button", { name: "Properties" }).click();
        await page.getByRole("button", { name: "Delete due" }).click();
        await expect(page.getByLabel("due value")).toHaveCount(0);
        await page.getByRole("button", { name: "Open Dune" }).click();
        await expect(page).toHaveURL(duneUrl);
    });
});
