import type { Page } from "@playwright/test";
import { expect, goHome, test } from "./fixtures";

const filler = Array.from({ length: 40 }, (_, index) => `Filler line ${index + 1}`).join("\n\n");
const guide = `---\nkind: guide\n---\n\nIntro of the guide\n\n${filler}\n\n# Setup\n\nRun the installer. ^tip\n\n## Details\n\nSee [[Host]].\n\n# Other\n\nNot embedded here`;
const host = "![[Guide#Setup]]\n\n![[Guide#^tip]]\n\nSee ![[Guide]] inline\n\n![[Nope]]\n\n![[Guide#Missing]]";

const seed = (page: Page, notes: Array<{ id: string; title: string; content: string }>) =>
    page.evaluate(async (items) => {
        const storePath = "/packages/editor/src/store/global.store.ts";
        const notePath = "/packages/editor/src/store/note.ts";
        const { globalDispatch, repositories } = await import(storePath);
        const { Note } = await import(notePath);
        for (const item of items) {await repositories.notes.save(Note.parse(item));}
        globalDispatch.notes(await repositories.notes.getAll());
    }, notes);

const contentOf = (page: Page, id: string) =>
    page.evaluate(async (noteId) => {
        const path = "/packages/editor/src/store/repositories/index.ts";
        const { repositories } = await import(path);
        return (await repositories.notes.getOne(noteId))?.content as string;
    }, id);

const open = async (page: Page) => {
    await goHome(page);
    await seed(page, [
        { id: "guide", title: "Guide", content: guide },
        { id: "host", title: "Host", content: host },
    ]);
    await page.goto("/note/host");
    const editor = page.locator("#editor-container-host .ProseMirror");
    await expect(editor).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
    return editor;
};

test.describe("note embeds", () => {
    test("shows a note's heading and block, keeps the markdown and jumps to the source", async ({
        cleanPage: page,
    }, testInfo) => {
        const editor = await open(page);
        const section = editor.getByRole("region", { name: "Embedded note Guide #Setup" });
        await expect(section).toContainText("Run the installer.");
        await expect(section).toContainText("See Host.");
        await expect(section).not.toContainText("Not embedded here");
        const block = editor.getByRole("region", { name: "Embedded note Guide #^tip" });
        await expect(block).toContainText("Run the installer.");
        await expect(block).not.toContainText("Details");
        await expect(editor.getByRole("region", { name: "Embedded note Nope" })).toContainText("Note not found");
        await expect(editor.getByRole("region", { name: "Embedded note Guide #Missing" })).toContainText("Section not found");
        // An embed inside a sentence stays a link.
        await expect(editor.locator("p").filter({ hasText: "inline" }).locator('[data-type="mention"]')).toHaveCount(1);
        // The note starts with an embed, which must not be selected for the first key to replace.
        await expect(page.getByRole("toolbar", { name: "Formatting toolbar" })).toHaveCount(0);
        await page.keyboard.type("x");
        await expect(section).toBeVisible();
        await expect(editor.locator("p", { hasText: /^x$/ })).toBeVisible();
        await page.keyboard.press("ControlOrMeta+z");
        await expect(editor.locator("p", { hasText: /^x$/ })).toHaveCount(0);
        await page.screenshot({ path: testInfo.outputPath("embeds.png") });

        await editor.locator("p").filter({ hasText: "inline" }).click();
        // The caret moves a moment after the click, so wait until the embed is no longer selected.
        await expect(editor.locator(".ProseMirror-selectednode")).toHaveCount(0);
        await page.keyboard.press("End");
        await page.keyboard.type(" text");
        await page.keyboard.press("ControlOrMeta+s");
        await expect.poll(() => contentOf(page, "host")).toBe(host.replace("inline", "inline text"));

        await seed(page, [{ id: "guide", title: "Guide", content: guide.replace("Run the installer.", "Run the new installer.") }]);
        await expect(section).toContainText("Run the new installer.");

        await section.getByRole("button", { name: "Open Guide" }).click();
        await expect(page).toHaveURL(/\/note\/guide$/);
        const heading = page.locator("#editor-container-guide .ProseMirror h1", { hasText: "Setup" });
        await expect(heading).toBeInViewport();
    });

    test("turns a typed embed and the slash command into preview blocks", async ({ cleanPage: page }) => {
        const editor = await open(page);
        await editor.locator("p").filter({ hasText: "inline" }).click();
        await page.keyboard.press("End");
        await page.keyboard.press("Enter");
        await page.keyboard.type("![[Guide#Other]]");
        await expect(editor.getByRole("region", { name: "Embedded note Guide #Other" })).toContainText("Not embedded here");

        await editor.locator("p").filter({ hasText: "inline" }).click();
        await page.keyboard.press("End");
        await page.keyboard.press("Enter");
        await page.keyboard.type("/Embed");
        await page.getByRole("option", { name: /Embed note/ }).click();
        await page.getByLabel("Note to embed").fill("Guide#Details");
        await page.getByLabel("Note to embed").press("Enter");
        await expect(editor.getByRole("region", { name: "Embedded note Guide #Details" })).toContainText("See Host.");

        await page.keyboard.press("ControlOrMeta+s");
        await expect.poll(() => contentOf(page, "host")).toContain("![[Guide#Details]]");
        expect(await contentOf(page, "host")).toContain("![[Guide#Other]]");
    });
});
