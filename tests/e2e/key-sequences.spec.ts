import { createNote, expect, goHome, test } from "./fixtures";

const chord = "ControlOrMeta+;";

test.describe("key sequences", () => {
    test("run a command from the note editor without typing into the note", async ({ cleanPage: page }) => {
        await goHome(page);
        await createNote(page, "Sequence note", "hello world");
        const editor = page.locator(".ProseMirror").first();
        await editor.click();
        await page.keyboard.press("End");

        await page.keyboard.press(chord);
        await page.keyboard.press("f");
        await page.keyboard.press("b");

        await expect(page.getByRole("dialog").first()).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(editor).toHaveText("hello world");

        await editor.click();
        await page.keyboard.press(chord);
        await page.keyboard.press("g");
        await page.keyboard.press("s");
        await expect(page).toHaveURL(/\/settings/);
    });

    test("run a command from a text field and from an open dialog", async ({ cleanPage: page }) => {
        await goHome(page);
        const search = page.getByPlaceholder("Search notes…");
        await search.click();

        await page.keyboard.press(chord);
        await page.keyboard.press("g");
        await page.keyboard.press("n");

        await expect(page).toHaveURL(/\/notes$/);
        await expect(search).toHaveValue("");

        await page.keyboard.press("ControlOrMeta+n");
        const dialog = page.getByRole("dialog", { name: /Create new note/i });
        await expect(dialog).toBeVisible();
        await dialog.getByTitle("Note title").click();

        await page.keyboard.press(chord);
        await page.keyboard.press("g");
        await page.keyboard.press("t");

        await expect(page).toHaveURL(/\/today/);
        await expect(dialog.getByTitle("Note title")).toHaveValue("");
    });

    test("end with Escape or an unknown key, and leave later keys to the page", async ({ cleanPage: page }) => {
        await goHome(page);
        const search = page.getByPlaceholder("Search notes…");
        await search.click();

        await page.keyboard.press(chord);
        await page.keyboard.press("Escape");
        await page.keyboard.type("abc");
        await expect(search).toHaveValue("abc");

        await page.keyboard.press(chord);
        await page.keyboard.press("z");
        await page.keyboard.type("def");
        await expect(search).toHaveValue("abcdef");
        await expect(page).toHaveURL(/\/$/);
    });

    test("can be changed in Settings and keep working after a reload", async ({ cleanPage: page }) => {
        await page.goto("/settings/shortcuts", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "Keys" })).toBeVisible({ timeout: 30_000 });

        const sequence = page.getByRole("textbox", { name: "Sequence for Calendar" });
        await expect(sequence).toHaveValue("g c");
        await sequence.fill("x c");
        await sequence.press("Enter");
        await expect(page.getByRole("button", { name: "Reset the keys of Calendar" })).toBeVisible();

        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.getByRole("textbox", { name: "Sequence for Calendar" })).toHaveValue("x c");

        await page.getByRole("textbox", { name: "Sequence for Views" }).click();
        await page.keyboard.press(chord);
        await page.keyboard.press("x");
        await page.keyboard.press("c");
        await expect(page).toHaveURL(/\/calendar/);

        await page.goto("/settings/shortcuts", { waitUntil: "domcontentloaded" });
        await page.getByRole("textbox", { name: "Sequence for Calendar" }).click();
        await page.keyboard.press(chord);
        await page.keyboard.press("g");
        await page.keyboard.press("c");
        await expect(page).toHaveURL(/\/shortcuts/);
    });

    test("report a key that another command already uses", async ({ cleanPage: page }) => {
        await page.goto("/settings/shortcuts", { waitUntil: "domcontentloaded" });
        const views = page.getByRole("textbox", { name: "Sequence for Views" });
        await expect(views).toHaveValue("f v");

        await views.fill("g c");
        await views.press("Enter");

        await expect(page.getByRole("alert").filter({ hasText: "Already used by Calendar" })).toBeVisible();
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.getByRole("textbox", { name: "Sequence for Views" })).toHaveValue("f v");
    });

    test("record a new shortcut and use it", async ({ cleanPage: page }) => {
        await page.goto("/settings/shortcuts", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "Keys" })).toBeVisible({ timeout: 30_000 });

        await page.getByRole("button", { name: "Shortcut for Calendar" }).click();
        await page.keyboard.press("Alt+j");
        await expect(page.getByRole("button", { name: "Shortcut for Calendar" })).toContainText("J");
        await expect(page.getByRole("button", { name: "Reset the keys of Calendar" })).toBeVisible();

        await page.getByRole("textbox", { name: "Sequence for Views" }).click();
        await page.keyboard.press("Alt+j");
        await expect(page).toHaveURL(/\/calendar/);

        await page.goto("/settings/shortcuts", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: "Reset the keys of Calendar" }).click();
        await expect(page.getByRole("button", { name: "Shortcut for Calendar" })).toHaveText("None");
    });
});
