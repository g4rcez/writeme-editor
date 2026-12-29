import { createNote, expect, goHome, openExplorer, runCommand, test } from "./fixtures";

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
        await openExplorer(page);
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

    test("run a command from a terminal, and type nothing in it", async ({ cleanPage: page }) => {
        await goHome(page);
        await runCommand(page, "New Terminal");
        await expect(page).toHaveURL(/\/terminal\//);
        const terminal = page.getByRole("group", { name: "Terminal" }).first();
        await expect(terminal).toContainText("/workspace");
        await page.getByRole("textbox", { name: "Terminal" }).first().focus();
        const before = await terminal.textContent();

        await page.keyboard.press(chord);
        await page.keyboard.press("f");
        await page.keyboard.press("f");
        await expect(page.getByRole("dialog", { name: "Find a note" })).toBeVisible();
        await page.keyboard.press("Escape");
        expect(await terminal.textContent()).toBe(before);
    });

    test("end with Escape or an unknown key, and leave later keys to the page", async ({ cleanPage: page }) => {
        await goHome(page);
        await openExplorer(page);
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

        await page.getByRole("textbox", { name: "Sequence for Saved Views" }).click();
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
        const views = page.getByRole("textbox", { name: "Sequence for Saved Views" });
        await expect(views).toHaveValue("f v");

        await views.fill("g c");
        await views.press("Enter");

        await expect(page.getByRole("alert").filter({ hasText: "Already used by Calendar" })).toBeVisible();
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.getByRole("textbox", { name: "Sequence for Saved Views" })).toHaveValue("f v");
    });

    test("record a new shortcut and use it", async ({ cleanPage: page }) => {
        await page.goto("/settings/shortcuts", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "Keys" })).toBeVisible({ timeout: 30_000 });

        await page.getByRole("button", { name: "Shortcut for Calendar" }).click();
        await page.keyboard.press("Alt+j");
        await expect(page.getByRole("button", { name: "Shortcut for Calendar" })).toContainText("J");
        await expect(page.getByRole("button", { name: "Reset the keys of Calendar" })).toBeVisible();

        await page.getByRole("textbox", { name: "Sequence for Saved Views" }).click();
        await page.keyboard.press("Alt+j");
        await expect(page).toHaveURL(/\/calendar/);

        await page.goto("/settings/shortcuts", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: "Reset the keys of Calendar" }).click();
        await expect(page.getByRole("button", { name: "Shortcut for Calendar" })).toHaveText("None");
    });

    test("show what each key does after a pause, and narrow as keys are typed", async ({ cleanPage: page }) => {
        await goHome(page);
        const hints = page.locator("[data-key-hints]");

        await page.keyboard.press(chord);
        await expect(hints).toBeVisible();
        await expect(hints).toContainText("Find");
        await expect(hints).toContainText("Go to");
        await expect(hints).toContainText("Commander");

        await page.keyboard.press("f");
        await expect(hints).toContainText("Open note");
        await expect(hints).not.toContainText("Commander");
        await expect(hints.getByRole("button", { name: /Open Tabs/ })).toBeVisible();

        await page.keyboard.press("Backspace");
        await expect(hints).toContainText("Commander");

        await page.keyboard.press("Escape");
        await expect(hints).toBeHidden();
    });

    test("never show for a sequence typed at speed", async ({ cleanPage: page }) => {
        await goHome(page);

        await page.keyboard.press(chord);
        await page.keyboard.press("g");
        await page.keyboard.press("s");

        await expect(page).toHaveURL(/\/settings/);
        await expect(page.locator("[data-key-hints]")).toHaveCount(0);
    });

    test("can be used with the mouse, and take no focus from the field", async ({ cleanPage: page }) => {
        await goHome(page);
        await openExplorer(page);
        const search = page.getByPlaceholder("Search notes…");
        await search.click();

        await page.keyboard.press(chord);
        const hints = page.locator("[data-key-hints]");
        await expect(hints).toBeVisible();
        await expect(search).toBeFocused();

        await hints.getByRole("button", { name: /Go to/ }).click();
        await expect(hints).toContainText("Settings");
        await hints.getByRole("button", { name: /Settings/ }).click();

        await expect(page).toHaveURL(/\/settings/);
        await expect(hints).toBeHidden();
    });

    test("open a searchable list of every key with a question mark", async ({ cleanPage: page }) => {
        await goHome(page);

        await page.keyboard.press(chord);
        await page.keyboard.press("?");

        const dialog = page.getByRole("dialog", { name: "All shortcuts and commands" });
        await expect(dialog).toBeVisible();
        const rows = dialog.getByRole("list", { name: "Shortcuts and commands" }).getByRole("listitem");
        await expect(rows.first()).toBeVisible();
        const all = await rows.count();

        await dialog.getByTitle("Search shortcuts and commands").fill("open tabs");
        await expect(rows).not.toHaveCount(all);
        await expect(rows.filter({ hasText: "; f b" })).toHaveCount(1);
        await expect(rows.filter({ hasText: "Key sequence" })).toHaveCount(1);
    });

    for (const width of [768, 640]) {
        test(`stay inside a ${width} px wide window`, async ({ cleanPage: page }) => {
            await page.setViewportSize({ width, height: 600 });
            await goHome(page);

            await page.keyboard.press(chord);
            const hints = page.locator("[data-key-hints] > div");
            await expect(hints).toBeVisible();

            const box = await hints.boundingBox();
            if (!box) {throw new Error("The key hints have no bounds.");}
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.y + box.height).toBeLessThanOrEqual(600);
            await expect(hints.getByRole("button", { name: /Find/ })).toBeVisible();
        });
    }
});

