import { closeExplorer, createNote, expect, goHome, openExplorer, setEditorMode, test } from "./fixtures";

const WIDTHS = [375, 640, 768, 960, 1280, 1440] as const;

test.describe("editor layout", () => {
    test("the status line names its buttons and the keys that run them", async ({ cleanPage: page }) => {
        await goHome(page);
        await createNote(page, "Status line note", "Some words here.");

        const status = page.getByRole("contentinfo", { name: "Status" });
        await expect(status.getByRole("button", { name: "Notes", exact: true })).toHaveAttribute("title", /Find notes \(.*K\)/);
        await expect(status.getByRole("button", { name: "Commands", exact: true })).toHaveAttribute("title", /Commands \(.*P\)/);
        await expect(status.getByRole("button", { name: "Explorer", exact: true })).toHaveAttribute("title", /Explorer \(.*B\)/);
        await expect(status).toContainText("Status line note");
        await expect(status).toContainText("3 words");
        await status.getByRole("button", { name: "Notes", exact: true }).focus();
        await page.keyboard.press("Tab");
        await expect(status.getByRole("button", { name: "Commands", exact: true })).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(status.getByRole("button", { name: "Explorer", exact: true })).toBeFocused();
    });

    test("the note has no toolbar: its actions are commands, and the editor is the first thing to tab to", async ({
        cleanPage: page,
    }) => {
        await goHome(page);
        await createNote(page, "Commands instead of buttons");

        await expect(page.getByRole("toolbar", { name: "Note tools" })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Open note context" })).toHaveCount(0);
        for (const title of ["Edit as Markdown", "Edit as formatted text", "Note history", "Add frontmatter", "Split right"]) {
            await page.getByRole("contentinfo", { name: "Status" }).getByRole("button", { name: "Commands", exact: true }).click();
            const palette = page.getByRole("dialog", { name: "Command palette" });
            await palette.getByRole("combobox").fill(title);
            await expect(palette.getByRole("option", { name: new RegExp(`^${title}`) }).first()).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(palette).toBeHidden();
        }
    });

    test("the explorer fits at every width and gives focus back to the note on Escape", async ({ cleanPage: page }, testInfo) => {
        await goHome(page);
        await createNote(page, "Explorer layout note", "Paragraph one. Paragraph two.");
        await closeExplorer(page);
        const editor = page.locator(".ProseMirror").first();

        for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            await closeExplorer(page);
            await editor.click();
            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("e");
            const explorer = page.getByRole("complementary", { name: "Explorer" });
            await expect(explorer).toBeVisible();
            await expect
                .poll(async () => {
                    const bounds = await explorer.boundingBox();
                    return bounds !== null && bounds.x >= 0 && bounds.x + bounds.width <= width + 1;
                })
                .toBe(true);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            await page.screenshot({ path: testInfo.outputPath(`explorer-${width}.png`) });

            // A drawer in a narrow window closes on Escape. A sidebar beside the editor stays and the editor gets the focus.
            await page.keyboard.press("Escape");
            await expect(editor).toBeFocused();
            await expect(page.locator(".writeme-explorer-panel--open")).toHaveCount(width <= 767 ? 0 : 1);
        }
    });

    for (const theme of ["dark", "light"] as const) {
        test(`keeps the editor and the status line within the viewport in both editor modes (${theme})`, async ({
            cleanPage: page,
        }, testInfo) => {
            await page.goto("/settings/appearance");
            await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
            await page.getByRole("main", { name: "Settings" }).getByRole("combobox").selectOption(theme);
            await page.getByRole("button", { name: "Save Appearance" }).click();
            await goHome(page);
            await createNote(page, "Editor layout note");

            const status = page.getByRole("contentinfo", { name: "Status" });
            for (const width of [375, 640, 768, 1280]) {
                await page.setViewportSize({ width, height: 900 });
                for (const mode of ["formatted", "markdown"] as const) {
                    await setEditorMode(page, mode);
                    await expect(status).toBeVisible();
                    const statusBounds = await status.boundingBox();
                    const editorBounds = await page.locator(".writeme-editor").first().boundingBox();
                    if (!statusBounds || !editorBounds) {throw new Error("Expected visible editor and status line bounds");}
                    expect(statusBounds.x).toBeGreaterThanOrEqual(0);
                    expect(statusBounds.x + statusBounds.width).toBeLessThanOrEqual(width + 1);
                    expect(editorBounds.y + editorBounds.height).toBeLessThanOrEqual(statusBounds.y + 1);
                    for (const name of ["Notes", "Commands", "Explorer"]) {
                        const bounds = await status.getByRole("button", { name, exact: true }).boundingBox();
                        if (!bounds) {throw new Error(`Expected a visible ${name} button`);}
                        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
                    }
                    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
                    if (width === 375 || width === 1280) {
                        await page.locator(".writeme-editor-page").screenshot({
                            path: testInfo.outputPath(`editor-${theme}-${mode}-${width}.png`),
                        });
                    }
                }
            }
        });
    }

    test("keeps a long note readable beside the explorer at every width", async ({ cleanPage: page }, testInfo) => {
        await goHome(page);
        const content = Array.from(
            { length: 8 },
            (_, index) =>
                `Paragraph ${index + 1}. This longer note helps review line wrapping, reading width and the balance with the explorer across the responsive layouts. It includes enough text to continue below the first screen.`,
        ).join(" ");
        await createNote(page, "An intentionally long note title for responsive layout review", content);

        for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            // A window that gets narrow closes the explorer a moment later, so opening it before that would close it.
            if (width < 768) {await expect(page.locator(".writeme-explorer-panel--open")).toHaveCount(0);}
            await openExplorer(page);
            await expect(page.getByRole("complementary", { name: "Explorer" })).toBeVisible();
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            await page.screenshot({ path: testInfo.outputPath(`long-note-explorer-${width}.png`) });
            await closeExplorer(page);
        }

        await page.setViewportSize({ width: 1280, height: 900 });
        await page.keyboard.press("Control+Shift+P");
        await page.getByRole("combobox").fill("New Terminal");
        await page.getByRole("option", { name: /New Terminal/ }).click();
        await expect(page).toHaveURL(/\/terminal\/[^/]+$/);
        await expect(page.getByRole("group", { name: "Terminal" }).first()).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath("terminal-tab-1280.png") });
    });

    test("keyboard splits fit at every width and stack in a narrow window", async ({ cleanPage: page }, testInfo) => {
        await goHome(page);
        await closeExplorer(page);
        await createNote(page, "Split layout note", "Some text to split.");

        for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            await page.locator(".ProseMirror").first().click();
            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("w");
            await page.keyboard.press("v");
            const first = page.getByRole("region", { name: "Editor group 1", exact: true });
            const second = page.getByRole("region", { name: "Editor group 2", exact: true });
            await expect(second).toHaveAttribute("aria-current", "true");
            const a = await first.boundingBox();
            const b = await second.boundingBox();
            if (!a || !b) {throw new Error("Expected both splits to show");}
            if (width < 640) {expect(b.y).toBeGreaterThan(a.y);}
            else {expect(b.x).toBeGreaterThan(a.x);}
            expect(b.x + b.width).toBeLessThanOrEqual(width + 1);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            await page.screenshot({ path: testInfo.outputPath(`splits-${width}.png`) });
            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("w");
            await page.keyboard.press("q");
            await expect(page.getByRole("region", { name: "Editor group 2", exact: true })).toHaveCount(0);
            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("w");
            await page.keyboard.press("q");
            await expect(page.getByRole("region", { name: "Editor groups" })).toHaveCount(0);
        }
    });

    test("captures a terminal at a mobile viewport", async ({ cleanPage: page }, testInfo) => {
        await page.setViewportSize({ width: 375, height: 900 });
        await goHome(page);
        await page.keyboard.press("Control+Shift+P");
        await page.getByRole("combobox").fill("New Terminal");
        await page.getByRole("option", { name: /New Terminal/ }).click();
        await expect(page).toHaveURL(/\/terminal\/[^/]+$/);
        await expect(page.getByText("New Terminal", { exact: true })).toHaveCount(0);
        await expect(page.getByRole("group", { name: "Terminal" }).first()).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath("terminal-tab-375.png") });
    });

    test("runs Bash commands in the browser's virtual workspace", async ({ cleanPage: page }) => {
        await goHome(page);
        await page.keyboard.press("Control+Shift+P");
        await page.getByRole("combobox").fill("New Terminal");
        await page.getByRole("option", { name: /New Terminal/ }).click();
        await expect(page).toHaveURL(/\/terminal\/[^/]+$/);

        const terminal = page.getByRole("group", { name: "Terminal" }).first();
        const input = page.getByRole("textbox", { name: "Terminal" }).first();
        await expect(terminal).toBeVisible();
        await input.focus();
        await input.pressSequentially("echo WritemeBashReady");
        await input.press("Enter");
        await expect(terminal).toContainText("WritemeBashReady");

        await input.pressSequentially("pwd");
        await input.press("Enter");
        await expect(terminal).toContainText("/workspace");

        await input.pressSequentially("list-notes");
        await input.press("Enter");
        await expect(terminal).toContainText("Found");
    });
});
