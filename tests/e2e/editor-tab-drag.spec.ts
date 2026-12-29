import type { Locator, Page } from "@playwright/test";
import { closeExplorer, expect, goHome, test } from "./fixtures";

test.setTimeout(90_000);

async function createNote(page: Page, title: string): Promise<void> {
    await page
        .getByRole("main")
        .getByRole("button", { name: /^New note/ })
        .first()
        .click();
    const dialog = page.getByRole("dialog", { name: /Create new note/i });
    await dialog.getByTitle("Note title").fill(title);
    await dialog.getByRole("button", { name: /^Create/ }).click();
    await expect(page.getByRole("dialog", { name: /Create new note/i })).not.toBeVisible();
    await expect(page.getByRole("contentinfo", { name: "Status" }).getByText(title)).toBeVisible({
        timeout: 30_000,
    });
    await expect(page.locator(".writeme-tabs-bar-list [data-tab-id]").filter({ hasText: title })).toBeVisible();
}

test("reorders group tabs, nests splits, and collapses an emptied source group", async ({
    cleanPage: page,
}, testInfo) => {
    await goHome(page);
    await closeExplorer(page);
    await createNote(page, "Reference tab");
    await createNote(page, "Extra tab");
    await createNote(page, "Working tab");
    await expect
        .poll(async () => (await page.locator(".writeme-editor-drop-target").first().boundingBox())?.width ?? 0)
        .toBeGreaterThan(1100);
    await dragToEdge(
        page.locator(".writeme-tabs-bar-list [data-tab-id]").filter({ hasText: "Reference tab" }),
        page.locator(".writeme-editor-drop-target").first(),
        "right",
    );
    // The split that holds one note has no tab strip; the one that holds two has.
    await expect(page.getByRole("tablist")).toHaveCount(1);
    const first = page.getByRole("region", { name: "Editor group 1", exact: true });
    await dragTab(
        first.getByRole("tab", { name: "Extra tab", exact: true }),
        first.getByRole("tab", { name: "Working tab", exact: true }),
        { x: 4, y: 12 },
    );
    await expect(first.getByRole("tab").first()).toHaveText("Extra tab");
    await first.getByRole("tab", { name: "Working tab", exact: true }).click();
    await first.getByRole("tab", { name: "Working tab", exact: true }).press("ArrowLeft");
    await expect(first.getByRole("tab", { name: "Extra tab", exact: true })).toHaveAttribute("aria-selected", "true");
    await first.getByRole("tab", { name: "Extra tab", exact: true }).press("ArrowRight");
    await dragToEdge(
        first.getByRole("tab", { name: "Extra tab", exact: true }),
        first.locator(".writeme-editor-drop-target"),
        "top",
    );
    const third = page.getByRole("region", { name: "Editor group 3", exact: true });
    const second = page.getByRole("region", { name: "Editor group 2", exact: true });
    await expect(third).toBeVisible();
    const a = await first.boundingBox();
    const b = await second.boundingBox();
    const c = await third.boundingBox();
    if (!a || !b || !c) {throw new Error("Expected three editor groups");}
    expect(c.y).toBeLessThan(a.y);
    expect(b.x).toBeGreaterThan(a.x);
    expect(b.height).toBeGreaterThan(a.height);
    await page.screenshot({ path: testInfo.outputPath("nested-editor-groups.png") });
    await dragTab(
        page.locator(".writeme-tabs-bar-list [data-tab-id]").filter({ hasText: "Reference tab" }),
        first.locator(".writeme-editor-drop-target"),
    );
    await expect(page.getByRole("region", { name: /Editor group \d+$/ })).toHaveCount(2);
    await expect(first.getByRole("tab", { name: "Reference tab", exact: true })).toBeVisible();
    await expect(page.getByRole("tablist")).toHaveCount(1);
});

test("previews an edge split and leaves the layout intact when dragging is canceled", async ({ cleanPage: page }) => {
    await goHome(page);
    await createNote(page, "Reference tab");
    await createNote(page, "Working tab");
    const source = await page
        .locator(".writeme-tabs-bar-list [data-tab-id]")
        .filter({ hasText: "Reference tab" })
        .boundingBox();
    const target = await page.locator(".writeme-editor-drop-target").boundingBox();
    if (!source || !target) {throw new Error("Expected a tab and an editor");}
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
    await page.mouse.down();
    await page.mouse.move(source.x + source.width / 2 + 12, source.y + source.height / 2, { steps: 3 });
    await page.mouse.move(target.x + target.width - 8, target.y + target.height / 2, { steps: 3 });
    await page.mouse.move(target.x + target.width - 9, target.y + target.height / 2);
    await expect(page.getByLabel("Drop tab right", { exact: true })).toBeVisible();
    await expect(page.locator("[data-motion-tab-ghost]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-motion-tab-ghost]")).toHaveCount(0);
    await page.mouse.up();
    await expect(page.locator(".writeme-editor-drop-preview")).toHaveCount(0);
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await expect(
        page.getByRole("contentinfo", { name: "Status" }).getByText("Working tab"),
    ).toBeVisible();
});

test("copies a dragged tab with the platform modifier", async ({ cleanPage: page }) => {
    await goHome(page);
    await createNote(page, "Reference tab");
    await createNote(page, "Working tab");
    await dragToEdge(
        page.locator(".writeme-tabs-bar-list [data-tab-id]").filter({ hasText: "Reference tab" }),
        page.locator(".writeme-editor-drop-target").first(),
        "right",
    );
    const first = page.getByRole("region", { name: "Editor group 1", exact: true });
    const second = page.getByRole("region", { name: "Editor group 2", exact: true });
    const modifier = process.platform === "darwin" ? "Alt" : "Control";
    await page.keyboard.down(modifier);
    await dragToEdge(
        page.locator(".writeme-tabs-bar-list [data-tab-id]").filter({ hasText: "Reference tab" }),
        first.locator(".writeme-editor-drop-target"),
        "bottom",
    );
    await page.keyboard.up(modifier);
    await expect(page.locator('[data-note-title="Reference tab"]')).toHaveCount(2);
    await expect(page.getByRole("region", { name: /Editor group \d+$/ })).toHaveCount(3);
    await page.getByRole("region", { name: "Editor group 3", exact: true }).getByRole("button", { name: "Close pane 3" }).click({ force: true });
    await expect(page.getByRole("region", { name: /Editor group \d+$/ })).toHaveCount(2);
    await expect(second).toHaveAttribute("data-note-title", "Reference tab");
});

async function dragToEdge(tab: Locator, target: Locator, side: string): Promise<void> {
    const box = await target.boundingBox();
    if (!box) {throw new Error("Expected an editor drop target");}
    await dragTab(tab, target, {
        x: side === "left" ? 8 : side === "right" ? box.width - 8 : box.width / 2,
        y: side === "top" ? 8 : side === "bottom" ? box.height - 8 : box.height / 2,
    });
}

async function dragTab(tab: Locator, target: Locator, point?: { x: number; y: number }): Promise<void> {
    await tab.scrollIntoViewIfNeeded();
    const source = await tab.boundingBox();
    const destination = await target.boundingBox();
    if (!source || !destination) {throw new Error("Expected visible drag source and target");}
    const page = tab.page();
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
    await page.mouse.down();
    await page.mouse.move(source.x + source.width / 2 + 8, source.y + source.height / 2, { steps: 3 });
    await page.mouse.move(
        destination.x + (point?.x ?? destination.width / 2),
        destination.y + (point?.y ?? destination.height / 2),
        { steps: 10 },
    );
    await expect(page.locator("[data-motion-tab-ghost]")).toBeVisible();
    await page.mouse.up();
    await expect(page.locator("[data-motion-tab-ghost]")).toHaveCount(0);
}

test("reorders tabs and preserves the order after reload", async ({ cleanPage: page }) => {
    await goHome(page);
    await createNote(page, "First tab");
    await createNote(page, "Second tab");
    const tabs = page.locator(".writeme-tabs-bar-list [data-tab-id]");
    await dragTab(tabs.filter({ hasText: "First tab" }), tabs.filter({ hasText: "First tab" }));
    await expect(tabs.first()).toContainText("First tab");
    await dragTab(tabs.filter({ hasText: "Second tab" }), tabs.filter({ hasText: "First tab" }), { x: 4, y: 12 });
    await expect(tabs).toHaveText(["Second tab", "First tab"]);
    await page.reload();
    await expect(tabs).toHaveText(["Second tab", "First tab"]);
    await expect(tabs.first()).toHaveAttribute("aria-current", "page");
    await expect(
        page.getByRole("contentinfo", { name: "Status" }).getByText("Second tab"),
    ).toBeVisible();
});

test("supports reduced motion, keyboard activation, and closing a tab after dragging", async ({ cleanPage: page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await goHome(page);
    await createNote(page, "First tab");
    await createNote(page, "Second tab");
    const tabs = page.locator(".writeme-tabs-bar-list [data-tab-id]");
    await dragTab(tabs.filter({ hasText: "Second tab" }), tabs.filter({ hasText: "First tab" }), { x: 4, y: 12 });
    await expect(tabs.first()).toContainText("Second tab");
    await expect
        .poll(() => tabs.last().evaluate((element) => getComputedStyle(element.parentElement!).transform))
        .toBe("none");
    await tabs.filter({ hasText: "First tab" }).click();
    await expect(
        page.getByRole("contentinfo", { name: "Status" }).getByText("First tab"),
    ).toBeVisible();
    await tabs.filter({ hasText: "Second tab" }).press("Enter");
    await expect(
        page.getByRole("contentinfo", { name: "Status" }).getByText("Second tab"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Close Second tab", exact: true }).click();
    await expect(tabs).toHaveCount(1);
    await expect(tabs.first()).toContainText("First tab");
});

test("moves a tab to the empty end of the strip", async ({ cleanPage: page }) => {
    await goHome(page);
    await createNote(page, "First tab");
    await createNote(page, "Second tab");
    const tabs = page.locator(".writeme-tabs-bar-list [data-tab-id]");
    const list = page.locator(".writeme-tabs-bar-list");
    const rect = await list.boundingBox();
    if (!rect) {throw new Error("Expected a tab strip");}
    await dragTab(tabs.filter({ hasText: "First tab" }), list, { x: rect.width - 8, y: rect.height / 2 });
    await expect(tabs.last()).toContainText("First tab");
});

for (const side of ["left", "right", "top", "bottom"]) {
    test(`drops a tab at the ${side} edge to create an editor group`, async ({ cleanPage: page }) => {
        await goHome(page);
        await createNote(page, "Reference tab");
        await createNote(page, "Working tab");
        const target = page.locator(".writeme-editor-drop-target").first();
        await dragToEdge(
            page.locator(".writeme-tabs-bar-list [data-tab-id]").filter({ hasText: "Reference tab" }),
            target,
            side,
        );
        const reference = page.locator('[data-editor-pane-id][data-note-title="Reference tab"]');
        const working = page.locator('[data-editor-pane-id][data-note-title="Working tab"]');
        await expect(reference).toHaveCount(1);
        await expect(working).toHaveCount(1);
        const a = await reference.boundingBox();
        const b = await working.boundingBox();
        if (!a || !b) {throw new Error("Expected both editor groups");}
        expect(
            side === "left" ? a.x < b.x : side === "right" ? a.x > b.x : side === "top" ? a.y < b.y : a.y > b.y,
        ).toBe(true);
        await expect(page.getByRole("textbox", { name: "Note editor", exact: true })).toHaveCount(2);
    });
}

test("a split made by dragging a tab to an edge is still there after a reload", async ({ cleanPage: page }) => {
    await goHome(page);
    await createNote(page, "Reference tab");
    await createNote(page, "Working tab");
    const target = page.locator(".writeme-editor-drop-target").first();
    await dragToEdge(page.locator(".writeme-tabs-bar-list [data-tab-id]").filter({ hasText: "Reference tab" }), target, "right");
    const groups = page.getByRole("region", { name: /Editor group \d+$/ });
    await expect(groups).toHaveCount(2);
    const titles = async () => Promise.all((await groups.all()).map((group) => group.getAttribute("data-note-title")));
    const before = await titles();

    await page.reload({ waitUntil: "domcontentloaded" });

    await expect(groups).toHaveCount(2, { timeout: 30_000 });
    expect(await titles()).toEqual(before);
});

test("a split with one note has no header, a close button on hover, and the active split is outlined", async ({
    cleanPage: page,
}) => {
    await goHome(page);
    await createNote(page, "Reference tab");
    await createNote(page, "Working tab");
    const target = page.locator(".writeme-editor-drop-target").first();
    await dragToEdge(page.locator(".writeme-tabs-bar-list [data-tab-id]").filter({ hasText: "Reference tab" }), target, "right");
    const groups = page.getByRole("region", { name: /Editor group \d+$/ });
    await expect(groups).toHaveCount(2);

    for (const group of await groups.all()) {
        await expect(group.getByRole("tablist")).toHaveCount(0);
        await expect(group.getByRole("combobox")).toHaveCount(0);
        await expect(group.getByRole("button", { name: /^Close pane \d$/ })).toHaveCount(1);
        await expect(group.locator(".writeme-editor-group-header")).toHaveCount(0);
    }
    await expect(page.locator('[aria-current="true"].writeme-editor-group')).toHaveCount(1);
    await groups.first().getByRole("textbox", { name: "Note editor", exact: true }).click();
    await expect(groups.first()).toHaveAttribute("aria-current", "true");
    await expect(groups.first()).toHaveCSS("outline-style", "solid");
    await groups.last().getByRole("textbox", { name: "Note editor", exact: true }).click();
    await expect(groups.last()).toHaveAttribute("aria-current", "true");
    await expect(groups.first()).not.toHaveAttribute("aria-current");
    await expect(groups.first()).toHaveCSS("outline-style", "none");

    const close = groups.last().getByRole("button", { name: /^Close pane \d$/ });
    await expect(close).toHaveCSS("opacity", "1");
    await groups.first().hover();
    await expect(groups.first().getByRole("button", { name: /^Close pane \d$/ })).toHaveCSS("opacity", "1");
});
