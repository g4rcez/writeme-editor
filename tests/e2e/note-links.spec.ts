import { createNote, goHome, test, expect } from "./fixtures";

test.describe("note links", () => {
    test("shows outgoing notes and incoming link excerpts", async ({ cleanPage: page }) => {
        await goHome(page);
        const targetUrl = await createNote(page, "Link target");
        await createNote(page, "Link source");
        const editor = page.getByRole("textbox", { name: "Note editor", exact: true });
        await editor.click();
        await editor.evaluate((element) => {
            const clipboardData = new DataTransfer();
            clipboardData.setData("text/plain", "This points to [[Link target|the roadmap]].");
            element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
        });
        await editor.press("ControlOrMeta+s");
        await expect(page.locator(".writeme-editor-status-bar output").first()).toHaveText("Saved", { timeout: 15_000 });

        await page.keyboard.press("ControlOrMeta+;");
        await page.keyboard.press("f");
        await page.keyboard.press("l");
        const sourceLinks = page.getByRole("dialog", { name: "Links and backlinks" });
        await expect(sourceLinks.getByText("Links from this note")).toBeVisible();
        await expect(sourceLinks.getByRole("option", { name: /Link target/ })).toBeVisible();
        await page.keyboard.press("Escape");

        await page.goto(targetUrl);
        await page.keyboard.press("ControlOrMeta+;");
        await page.keyboard.press("f");
        await page.keyboard.press("l");
        const targetLinks = page.getByRole("dialog", { name: "Links and backlinks" });
        await expect(targetLinks.getByText("Links to this note")).toBeVisible();
        const backlink = targetLinks.getByRole("option", { name: /Link source/ });
        await expect(backlink).toBeVisible();
        await expect(backlink).toContainText("This points to the roadmap.");
    });
});
