import { createNote, expect, goHome, splitRight, test } from "./fixtures";

/** Types a key sequence after the chord, as a person does. */
const sequence = async (page: import("@playwright/test").Page, ...keys: Array<string>): Promise<void> => {
    await page.keyboard.press("ControlOrMeta+;");
    for (const key of keys) {await page.keyboard.press(key);}
};

/** Opens a note from the notes picker in the active split, the way Ctrl/Cmd+Enter does. */
const openBeside = async (page: import("@playwright/test").Page, title: string): Promise<void> => {
    await page.keyboard.press("ControlOrMeta+k");
    const finder = page.getByRole("dialog", { name: "Find a note" });
    await finder.getByRole("combobox").fill(title);
    await expect(finder.getByRole("option", { name: new RegExp(title) })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(finder).toBeHidden();
};

const endOfDocument = process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End";

test.describe("editor workbench", () => {
    test("keeps concurrent large-document worker loads isolated between editor groups", async ({ cleanPage: page }) => {
        await goHome(page);
        const ids = await page.evaluate(async () => {
            const { Note } = (await import(
                String("/packages/editor/src/store/note.ts")
            )) as typeof import("../../packages/editor/src/store/note");
            const { repositories } = (await import(
                String("/packages/editor/src/store/repositories/index.ts")
            )) as typeof import("../../packages/editor/src/store/repositories");
            const first = Note.new("First large document", `# FIRST_ONLY\n\n${"Alpha ".repeat(10_000)}`);
            const second = Note.new("Second large document", `# SECOND_ONLY\n\n${"Beta ".repeat(12_000)}`);
            await repositories.notes.save(first);
            await repositories.notes.save(second);
            return { first: first.id, second: second.id };
        });
        await page.goto(`/note/${ids.first}`, { waitUntil: "domcontentloaded" });
        await expect(page.locator(".writeme-editor")).toHaveAttribute("aria-busy", "false");
        await splitRight(page);
        await openBeside(page, "Second large document");
        const first = page.getByRole("region", { name: "Editor group 1", exact: true });
        const second = page.getByRole("region", { name: "Editor group 2", exact: true });
        await expect(first.locator(".writeme-editor")).toHaveAttribute("aria-busy", "false");
        await expect(second.locator(".writeme-editor")).toHaveAttribute("aria-busy", "false");
        const firstEditor = first.getByRole("textbox", { name: "Note editor", exact: true });
        const secondEditor = second.getByRole("textbox", { name: "Note editor", exact: true });
        await expect(firstEditor).toContainText("FIRST_ONLY");
        await expect(firstEditor).not.toContainText("SECOND_ONLY");
        await expect(secondEditor).toContainText("SECOND_ONLY");
        await expect(secondEditor).not.toContainText("FIRST_ONLY");
        await secondEditor.click();
        await secondEditor.press(endOfDocument);
        await secondEditor.press("Enter");
        await secondEditor.pressSequentially("SECOND_EDIT");
        await secondEditor.press("ControlOrMeta+s");
        await expect
            .poll(() =>
                page.evaluate(async (id) => {
                    const { repositories } = (await import(
                        String("/packages/editor/src/store/repositories/index.ts")
                    )) as typeof import("../../packages/editor/src/store/repositories");
                    const saved = await repositories.notes.getOne(id);
                    return saved?.content.includes("SECOND_EDIT") && !saved.content.includes("FIRST_ONLY");
                }, ids.second),
            )
            .toBe(true);
        await expect(firstEditor).not.toContainText("SECOND_EDIT");
    });

    test("keeps documents in independent, resizable editor groups", async ({ cleanPage: page }, testInfo) => {
        await goHome(page);
        await createNote(page, "Reference document", "Reference text stays in its own editor.");
        await goHome(page);
        const workingUrl = await createNote(page, "Working document", "Working text stays in its own editor.");
        await splitRight(page);

        const first = page.getByRole("region", { name: "Editor group 1", exact: true });
        const second = page.getByRole("region", { name: "Editor group 2", exact: true });
        await expect(first.getByRole("textbox", { name: "Note editor", exact: true })).toContainText("Working text");
        await expect(second.getByRole("textbox", { name: "Note editor", exact: true })).toContainText("Working text");
        await expect(second).toHaveAttribute("data-active", "true");
        await expect(second).toHaveAttribute("aria-current", "true");
        await expect(first).not.toHaveAttribute("aria-current");
        await openBeside(page, "Reference document");
        await expect(second.getByRole("textbox", { name: "Note editor", exact: true })).toContainText("Reference text");
        await expect(first.getByRole("textbox", { name: "Note editor", exact: true })).toContainText("Working text");

        const header = first.locator(".writeme-editor-group-header");
        await expect(second.locator(".writeme-editor-group-header")).toHaveCSS("border-top-color", /rgb\((?!0, 0, 0)/);
        await expect(header).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
        await first.getByRole("textbox", { name: "Note editor", exact: true }).click();
        await expect(first).toHaveAttribute("data-active", "true");
        await expect(second).toHaveAttribute("data-active", "false");
        await expect(page).toHaveURL(workingUrl);

        const separator = page.getByRole("separator", { name: "Resize editor groups 1 and 2" });
        const initialWidth = await first.evaluate((element) => element.getBoundingClientRect().width);
        await separator.focus();
        await separator.press("ArrowRight");
        await expect
            .poll(() => first.evaluate((element) => element.getBoundingClientRect().width))
            .toBeGreaterThan(initialWidth);
        await page.getByRole("textbox", { name: "Note editor", exact: true }).first().click();
        await sequence(page, "w", "=");
        await expect
            .poll(async () =>
                Math.abs(
                    (await first.evaluate((element) => element.getBoundingClientRect().width)) -
                        (await second.evaluate((element) => element.getBoundingClientRect().width)),
                ),
            )
            .toBeLessThanOrEqual(1);

        const equalWidth = await first.evaluate((element) => element.getBoundingClientRect().width);
        const divider = await separator.boundingBox();
        if (!divider) {throw new Error("Expected a visible editor divider");}
        await page.mouse.move(divider.x + divider.width / 2, divider.y + divider.height / 2);
        await page.mouse.down();
        await page.mouse.move(divider.x + 48, divider.y + divider.height / 2);
        await page.mouse.up();
        await expect
            .poll(() => first.evaluate((element) => element.getBoundingClientRect().width))
            .toBeGreaterThan(equalWidth);

        await page.emulateMedia({ reducedMotion: "reduce" });
        for (const width of [375, 768, 1280]) {
            await page.setViewportSize({ width, height: 900 });
            await expect
                .poll(async () => {
                    const a = await first.boundingBox();
                    const b = await second.boundingBox();
                    if (!a || !b) {return false;}
                    return width < 640 ? b.y > a.y && Math.abs(b.x - a.x) <= 1 : b.x > a.x;
                })
                .toBe(true);
            await expect(header).toHaveCSS("height", width <= 640 ? "44px" : "40px");
            await expect(separator).toHaveCSS("cursor", width < 640 ? "row-resize" : "col-resize");
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            const status = page.getByRole("contentinfo", { name: "Status" });
            const groupBottom = await second.evaluate((element) => element.getBoundingClientRect().bottom);
            const statusTop = await status.evaluate((element) => element.getBoundingClientRect().top);
            expect(groupBottom).toBeLessThanOrEqual(statusTop + 1);
            await page.screenshot({ path: testInfo.outputPath(`editor-groups-${width}.png`) });
        }

        await page.emulateMedia({ media: "print" });
        await expect(header).toHaveCSS("display", "none");
        await expect(
            page.getByRole("separator", { name: "Resize editor groups 1 and 2", includeHidden: true }),
        ).toHaveCSS("display", "none");
        await expect(first.locator(".writeme-editor-group-scroll-container")).toHaveCSS("overflow-y", "visible");
        await page.emulateMedia({ media: "screen" });

        await page.setViewportSize({ width: 1280, height: 900 });
        await second.getByRole("button", { name: "Close pane 2" }).click();
        await expect(page.getByRole("region", { name: "Editor group 2" })).toHaveCount(0);
        await first.getByRole("button", { name: "Close pane 1" }).isDisabled();
        await sequence(page, "w", "q");
        await expect(page.getByRole("region", { name: "Editor groups" })).not.toBeVisible();
        await expect(page.getByRole("textbox", { name: "Note editor", exact: true })).toContainText("Working text");
    });

    test.describe("keyboard splits", () => {
        const editorOf = (group: import("@playwright/test").Locator) =>
            group.getByRole("textbox", { name: "Note editor", exact: true });

        test("split, move, edit both, resize and close without the mouse", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Shared note", "Start.");
            const group = (number: number) => page.getByRole("region", { name: `Editor group ${number}`, exact: true });

            await editorOf(page.locator("body")).first().click();
            await sequence(page, "w", "v");
            await expect(group(2)).toHaveAttribute("aria-current", "true");
            await expect(editorOf(group(2))).toContainText("Start.");

            await sequence(page, "w", "s");
            await expect(group(3)).toHaveAttribute("aria-current", "true");
            const right = await group(2).boundingBox();
            const below = await group(3).boundingBox();
            if (!right || !below) {throw new Error("Expected visible groups");}
            expect(below.y).toBeGreaterThan(right.y);

            await sequence(page, "w", "ArrowUp");
            await expect(group(2)).toHaveAttribute("aria-current", "true");
            await expect(editorOf(group(2))).toBeFocused();
            await sequence(page, "w", "ArrowLeft");
            await expect(group(1)).toHaveAttribute("aria-current", "true");
            await expect(editorOf(group(1))).toBeFocused();
            await sequence(page, "w", "ArrowLeft");
            await expect(group(1)).toHaveAttribute("aria-current", "true");
            await sequence(page, "w", "ArrowRight");
            await expect(group(2)).toHaveAttribute("aria-current", "true");
            await sequence(page, "w", "ArrowDown");
            await expect(group(3)).toHaveAttribute("aria-current", "true");

            const before = await group(3).evaluate((element) => element.getBoundingClientRect().height);
            await sequence(page, "w", "+");
            await expect
                .poll(() => group(3).evaluate((element) => element.getBoundingClientRect().height))
                .toBeGreaterThan(before);
            await sequence(page, "w", "=");
            await expect
                .poll(async () =>
                    Math.abs(
                        (await group(2).evaluate((element) => element.getBoundingClientRect().height)) -
                            (await group(3).evaluate((element) => element.getBoundingClientRect().height)),
                    ),
                )
                .toBeLessThanOrEqual(1);

            await sequence(page, "w", "q");
            await expect(group(3)).toHaveCount(0);
            await expect(group(2)).toHaveAttribute("aria-current", "true");
            await sequence(page, "w", "q");
            await sequence(page, "w", "q");
            await expect(page.getByRole("region", { name: "Editor groups" })).not.toBeVisible();
            await expect(page.getByRole("textbox", { name: "Note editor", exact: true })).toContainText("Start.");
        });

        test("the same note in two splits keeps what is typed in either", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Twin note", "Base.");
            await splitRight(page);
            const first = page.getByRole("region", { name: "Editor group 1", exact: true });
            const second = page.getByRole("region", { name: "Editor group 2", exact: true });

            await editorOf(first).click();
            await page.keyboard.press("ControlOrMeta+End");
            await page.keyboard.type(" Left.");
            await expect(editorOf(first)).toContainText("Base. Left.");
            await sequence(page, "w", "ArrowRight");
            await expect(editorOf(second)).toBeFocused();
            await page.keyboard.press("ControlOrMeta+End");
            await page.keyboard.type(" Right.");
            await page.keyboard.press("ControlOrMeta+s");
            await expect
                .poll(() =>
                    page.evaluate(async () => {
                        const { repositories } = (await import(
                            String("/packages/editor/src/store/repositories/index.ts")
                        )) as typeof import("../../packages/editor/src/store/repositories");
                        const notes = await repositories.notes.getAll();
                        return notes.find((note) => note.title === "Twin note")?.content ?? "";
                    }),
                )
                .toMatch(/Right\./);
            const saved = await page.evaluate(async () => {
                const { repositories } = (await import(
                    String("/packages/editor/src/store/repositories/index.ts")
                )) as typeof import("../../packages/editor/src/store/repositories");
                return (await repositories.notes.getAll()).find((note) => note.title === "Twin note")?.content ?? "";
            });
            expect(saved).toContain("Base.");
        });

        test("a reload brings back the same splits, notes and active split, and drops a deleted note", async ({
            cleanPage: page,
        }) => {
            await goHome(page);
            await createNote(page, "Kept note", "Kept text.");
            await goHome(page);
            const mainUrl = await createNote(page, "Main note", "Main text.");
            await splitRight(page);
            await openBeside(page, "Kept note");
            await sequence(page, "w", "s");
            const group = (number: number) => page.getByRole("region", { name: `Editor group ${number}`, exact: true });
            await expect(group(3)).toHaveAttribute("aria-current", "true");
            await sequence(page, "w", "ArrowUp");
            await expect(group(2)).toHaveAttribute("aria-current", "true");

            await page.reload({ waitUntil: "domcontentloaded" });
            await expect(page).toHaveURL(mainUrl);
            await expect(group(1)).toBeVisible({ timeout: 30_000 });
            await expect(group(3)).toBeVisible();
            await expect(editorOf(group(1))).toContainText("Main text.");
            await expect(editorOf(group(2))).toContainText("Kept text.");
            await expect(editorOf(group(3))).toContainText("Kept text.");
            await expect(group(2)).toHaveAttribute("aria-current", "true");
            const right = await group(2).boundingBox();
            const below = await group(3).boundingBox();
            if (!right || !below) {throw new Error("Expected visible groups");}
            expect(below.y).toBeGreaterThan(right.y);
            await page.evaluate(async () => {
                const { repositories } = (await import(
                    String("/packages/editor/src/store/repositories/index.ts")
                )) as typeof import("../../packages/editor/src/store/repositories");
                const kept = (await repositories.notes.getAll()).find((note) => note.title === "Kept note");
                if (kept) {await repositories.notes.delete?.(kept.id);}
            });
            await page.reload({ waitUntil: "domcontentloaded" });
            await expect(group(1)).toBeVisible({ timeout: 30_000 });
            await expect(page.getByText("Kept text.")).toHaveCount(0);
        });

        test("after a picker, a dialog or the explorer closes, typing goes into the note", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Typing target", "Words: ");
            const editor = page.locator(".ProseMirror").first();
            await editor.click();
            await page.keyboard.press("ControlOrMeta+End");

            await page.keyboard.press("ControlOrMeta+k");
            await expect(page.getByRole("dialog", { name: "Find a note" })).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(editor).toBeFocused();
            await page.keyboard.type("a");
            await expect(editor).toContainText("Words: a");

            await page.keyboard.press("ControlOrMeta+Shift+p");
            await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(editor).toBeFocused();
            await page.keyboard.type("b");
            await expect(editor).toContainText("Words: ab");

            await page.keyboard.press("ControlOrMeta+n");
            await expect(page.getByRole("dialog", { name: /Create new note/i })).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(editor).toBeFocused();
            await page.keyboard.type("c");
            await expect(editor).toContainText("Words: abc");

            await page
                .getByRole("contentinfo", { name: "Status" })
                .getByRole("button", { name: "Commands", exact: true })
                .click();
            await page.keyboard.press("Escape");
            await expect(editor).toBeFocused();
            await page.keyboard.type("d");
            await expect(editor).toContainText("Words: abcd");

            await page
                .getByRole("contentinfo", { name: "Status" })
                .getByRole("button", { name: "Explorer", exact: true })
                .click();
            await expect(page.getByRole("complementary", { name: "Explorer" })).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(editor).toBeFocused();
            await page.keyboard.type("e");
            await expect(editor).toContainText("Words: abcde");
        });
    });

    for (const theme of ["dark", "light"] as const) {
        test(`keeps the last line above the footer while typing (${theme})`, async ({ cleanPage: page }, testInfo) => {
            await page.goto("/settings/appearance");
            await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
            await page.getByRole("main", { name: "Settings" }).getByRole("combobox").selectOption(theme);
            await goHome(page);
            await createNote(page, "End of document");
            const editor = page.getByRole("textbox", { name: "Note editor", exact: true });

            for (const width of [375, 1280]) {
                await page.setViewportSize({ width, height: 900 });
                await editor.fill("A longer document keeps the final line below the first screen. ".repeat(90));
                await editor.press(endOfDocument);
                await editor.press("Enter");
                await editor.pressSequentially("unpredictable");
                await expect(editor.locator("p").last()).toHaveText("unpredictable");
                await expect
                    .poll(() =>
                        page.evaluate(() => {
                            const selection = window.getSelection();
                            const footer = document.querySelector(".writeme-editor-status-bar");
                            if (!selection?.rangeCount || !footer) {return -1;}
                            const range = selection.getRangeAt(0).cloneRange();
                            if (range.startContainer.nodeType === Node.TEXT_NODE && range.startOffset > 0) {
                                range.setStart(range.startContainer, range.startOffset - 1);
                            }
                            const caret = range.getBoundingClientRect();
                            return caret.height > 0 ? footer.getBoundingClientRect().top - caret.bottom : -1;
                        }),
                    )
                    .toBeGreaterThanOrEqual(16);
                expect(
                    await page.locator("#main-scroll-container").evaluate((element) => element.scrollTop),
                ).toBeGreaterThan(0);
                await page.screenshot({ path: testInfo.outputPath(`editor-end-${theme}-${width}.png`) });
            }
        });
    }

    test("pastes a single word into empty text and code blocks", async ({ cleanPage: page, context }) => {
        await context.grantPermissions(["clipboard-read", "clipboard-write"]);
        await goHome(page);
        await createNote(page, "Plain text paste");
        const editor = page.getByRole("textbox", { name: "Note editor", exact: true });
        await editor.fill("");
        await page.evaluate(() => navigator.clipboard.writeText("unpredictable"));
        await editor.press("ControlOrMeta+V");
        await expect(editor).toHaveText("unpredictable");

        await editor.press("ControlOrMeta+A");
        await editor.press("ControlOrMeta+V");
        await expect(editor).toHaveText("unpredictable");

        await editor.press("ControlOrMeta+A");
        await editor.press("Backspace");
        await editor.pressSequentially("```text");
        await editor.press("Space");
        const code = editor.locator(".node-codeBlock [data-node-view-content]");
        await expect(code).toBeVisible();
        await expect(code).toHaveText("");
        await editor.press("ControlOrMeta+V");
        await expect(code).toHaveText("unpredictable");
    });

    test("keeps nested list items tighter than top-level items", async ({ cleanPage: page, context }, testInfo) => {
        await context.grantPermissions(["clipboard-read", "clipboard-write"]);
        await goHome(page);
        await createNote(page, "Grouped subitems");
        const editor = page.getByRole("textbox", { name: "Note editor", exact: true });
        await editor.fill("");
        await page.evaluate(() =>
            navigator.clipboard.writeText(
                [
                    "1. First parent item",
                    "2. Second parent item",
                    "   1. First related child with enough detail to wrap at narrow widths without clipping text.",
                    "   2. Second related child",
                    "3. Next parent item",
                ].join("\n"),
            ),
        );
        await editor.press("ControlOrMeta+V");
        const nested = editor.locator("ol ol").first();
        await expect(nested).toBeVisible();
        await expect(nested.locator(":scope > li")).toHaveCount(2);
        await expect(nested.locator(":scope > li > p")).toHaveText([
            "First related child with enough detail to wrap at narrow widths without clipping text.",
            "Second related child",
        ]);

        for (const width of [375, 1280]) {
            await page.setViewportSize({ width, height: 900 });
            const spacing = await nested.evaluate((list) => {
                const parentItem = list.parentElement;
                const parent = parentItem?.querySelector(":scope > p");
                const previousParent = parentItem?.previousElementSibling?.querySelector(":scope > p");
                const nextParent = parentItem?.nextElementSibling?.querySelector(":scope > p");
                const children = Array.from(list.querySelectorAll(":scope > li > p"));
                const firstChild = children[0];
                const lastChild = children[1];
                const editor = list.closest('[role="textbox"]');
                if (!parent || !previousParent || !nextParent || !firstChild || !lastChild || !editor) {
                    throw new Error("Expected nested children between top-level list items");
                }
                const editorBounds = editor.getBoundingClientRect();
                const lines = children.map((child) => {
                    const range = document.createRange();
                    range.selectNodeContents(child);
                    return Array.from(range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0);
                });
                return {
                    parentGap: parent.getBoundingClientRect().top - previousParent.getBoundingClientRect().bottom,
                    childGap: lastChild.getBoundingClientRect().top - firstChild.getBoundingClientRect().bottom,
                    beforeChildren: firstChild.getBoundingClientRect().top - parent.getBoundingClientRect().bottom,
                    afterChildren: nextParent.getBoundingClientRect().top - lastChild.getBoundingClientRect().bottom,
                    textFits: children.every((child, index) => {
                        const bounds = child.getBoundingClientRect();
                        const textLines = lines[index]!;
                        return (
                            textLines.length > 0 &&
                            textLines.every(
                                (line) =>
                                    line.left >= Math.max(bounds.left, editorBounds.left) - 1 &&
                                    line.right <= Math.min(bounds.right, editorBounds.right) + 1 &&
                                    line.top >= bounds.top - 1 &&
                                    line.bottom <= bounds.bottom + 1,
                            )
                        );
                    }),
                };
            });
            expect(spacing.parentGap).toBeGreaterThan(0);
            expect(spacing.childGap).toBeGreaterThanOrEqual(0);
            expect(spacing.childGap).toBeLessThan(spacing.parentGap);
            expect(spacing.beforeChildren).toBeGreaterThanOrEqual(0);
            expect(spacing.beforeChildren).toBeLessThan(spacing.parentGap);
            expect(spacing.afterChildren).toBeGreaterThan(spacing.childGap);
            expect(spacing.textFits).toBe(true);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            await editor.screenshot({ path: testInfo.outputPath(`editor-list-${width}.png`) });
        }
    });
});
