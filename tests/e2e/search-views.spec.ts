import type { Page } from "@playwright/test";
import { expect, goHome, runCommand, test } from "./fixtures";

const escapedTag = String.raw`ação ' OR title = 'escaped\tag`;
const folder = "/vault/ação's";

type SeedNote = {
    id: string;
    title: string;
    tags?: Array<string>;
    noteType?: string;
    filePath?: string;
    updatedAt?: string;
    fileSize?: number;
};

// Browser-evaluated imports exercise Vite's renderer modules; runner imports cannot share browser storage.

async function seedNotes(page: Page, notes: Array<SeedNote>): Promise<void> {
    await page.evaluate(async (items) => {
        const storePath = "/packages/editor/src/store/global.store.ts";
        const notePath = "/packages/editor/src/store/note.ts";
        const { globalDispatch, repositories } = await import(storePath);
        const { Note } = await import(notePath);
        for (const item of items)
            {await repositories.notes.save(
                Note.parse({
                    ...item,
                    content: item.fileSize === undefined ? "Seeded note content" : "x".repeat(item.fileSize),
                    updatedAt: new Date(item.updatedAt ?? "2026-10-14T15:00:00Z"),
                }),
            );}
        globalDispatch.notes(await repositories.notes.getAll());
    }, notes);
}

async function openSeededView(page: Page, query: string, title: string): Promise<void> {
    const id = await page.evaluate(
        async ({ query, title }) => {
            const repositoryPath = "/packages/editor/src/store/repositories/index.ts";
            const viewPath = "/packages/editor/src/store/repositories/entities/view.ts";
            const { repositories } = await import(repositoryPath);
            const { View } = await import(viewPath);
            const id = crypto.randomUUID();
            const now = new Date();
            await repositories.views.save(
                new View(id, title, query, [{ field: "title", label: "Title" }], "table", null, "ASC", {}, now, now),
            );
            return id;
        },
        { query, title },
    );
    await page.goto(`/views/${id}`);
    await expect(page.getByTitle("View title", { exact: true })).toHaveValue(title);
}

async function savedQuery(page: Page): Promise<string | undefined> {
    return page.evaluate(async () => {
        const path = "/packages/editor/src/store/repositories/index.ts";
        const { repositories } = await import(path);
        return (await repositories.views.getOne(location.pathname.split("/").at(-1)))?.query;
    });
}

test.use({
    video: process.env.WRITEME_E2E_FAST === "1" ? "off" : { mode: "on", size: { width: 1440, height: 900 } },
});

test.describe("Search into saved Views", () => {
    test.use({ timezoneId: "America/Sao_Paulo" });

    for (const query of ["FROM notes GROUP BY noteType", "GROUP BY noteType"]) {
        test(`infers grouped columns and counts after reopening ${query}`, async ({ cleanPage: page }) => {
            await goHome(page);
            await seedNotes(page, [
                { id: "normal-1", title: "First normal" },
                { id: "normal-2", title: "Second normal" },
                { id: "reading", title: "Reading", noteType: "read-it-later" },
            ]);
            await openSeededView(page, query, "Grouped notes");
            const table = page.getByRole("main").getByRole("table");
            const assertGroups = async (): Promise<void> => {
                await expect(table.getByRole("columnheader", { name: /^notes\.noteType/ })).toBeVisible();
                await expect(table.getByRole("columnheader", { name: "COUNT(*)", exact: true })).toBeVisible();
                await expect(table.getByRole("columnheader", { name: /^Title/ })).toHaveCount(0);
                await expect(table.getByRole("row", { name: "read-it-later 1", exact: true })).toBeVisible();
                await expect(table.getByRole("row", { name: "note 2", exact: true })).toBeVisible();
            };
            await assertGroups();
            await page.reload();
            await assertGroups();
            await page.getByRole("button", { name: "All Views", exact: true }).click();
            await page.getByRole("button", { name: "Grouped notes", exact: true }).click();
            await assertGroups();
        });
    }

    test("repairs and removes intermediate numeric filters without losing sort or limit", async ({
        cleanPage: page,
    }) => {
        const errors: Array<string> = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await goHome(page);
        await seedNotes(page, [
            { id: "alpha", title: "Alpha sized", fileSize: 1500 },
            { id: "zebra", title: "Zebra sized", fileSize: 2000 },
            { id: "tiny", title: "Tiny sized", fileSize: 5 },
        ]);
        await openSeededView(page, "WHERE fileSize >= 10 ORDER BY title DESC LIMIT 1", "Numeric notes");
        await page.getByRole("button", { name: "Visual Filters", exact: true }).click();
        const value = page.getByTitle("Value", { exact: true });
        await value.fill("1e3");
        await expect.poll(() => savedQuery(page)).toBe("WHERE fileSize >= 1000\nORDER BY title DESC\nLIMIT 1");
        await value.fill("1e");
        await expect(page.getByRole("alert")).toContainText("Enter a finite number");
        await page.waitForTimeout(800);
        expect(await savedQuery(page)).toBe("WHERE fileSize >= 1000\nORDER BY title DESC\nLIMIT 1");
        await value.fill("1000");
        await expect(page.getByRole("alert")).toHaveCount(0);
        await expect(page.getByRole("main").getByRole("link", { name: "Zebra sized", exact: true })).toBeVisible();
        await expect.poll(() => savedQuery(page)).toBe("WHERE fileSize >= 1000\nORDER BY title DESC\nLIMIT 1");
        await value.fill("-");
        await expect(page.getByRole("alert")).toBeVisible();
        await page.getByRole("button", { name: "Remove filter", exact: true }).click();
        await expect(page.getByRole("alert")).toHaveCount(0);
        await expect.poll(() => savedQuery(page)).toBe("ORDER BY title DESC\nLIMIT 1");
        await page.reload();
        await expect(page.getByRole("main").getByRole("link")).toHaveCount(1);
        await expect(page.getByRole("main").getByRole("link", { name: "Zebra sized", exact: true })).toBeVisible();
        expect(errors).toEqual([]);
    });

    test("adds useful starter Views once, preserves edits, and respects deletion", async ({ cleanPage: page }) => {
        await goHome(page);
        await seedNotes(page, [
            { id: "latest", title: "Latest note" },
            { id: "reading", title: "Queued article", noteType: "read-it-later", updatedAt: "2026-10-13T15:00:00Z" },
        ]);
        await runCommand(page, "Views");
        await expect(page).toHaveURL(/\/views$/);
        await page.getByRole("button", { name: "Add starter Views", exact: true }).click();
        await expect(page.getByRole("button", { name: "Add starter Views", exact: true })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Recently edited", exact: true })).toHaveCount(1);
        await expect(page.getByRole("button", { name: "Reading queue", exact: true })).toHaveCount(1);
        await page.reload();
        await expect(page.getByRole("button", { name: "Recently edited", exact: true })).toHaveCount(1);
        await page.getByRole("button", { name: "Recently edited", exact: true }).click();
        const main = page.getByRole("main");
        await expect(main.getByRole("link", { name: "Latest note", exact: true })).toBeVisible();
        await expect(main.getByRole("link", { name: "Queued article", exact: true })).toBeVisible();
        const title = page.getByTitle("View title", { exact: true });
        await title.fill("My recent notes");
        await title.press("Enter");
        await expect
            .poll(async () =>
                page.evaluate(async () => {
                    const path = "/packages/editor/src/store/repositories/index.ts";
                    const { repositories } = await import(path);
                    return (await repositories.views.getOne("starter-view-recently-edited"))?.title;
                }),
            )
            .toBe("My recent notes");
        await page.getByRole("button", { name: "All Views", exact: true }).click();
        await expect(page.getByRole("button", { name: "Recently edited", exact: true })).toHaveCount(0);
        await page.getByRole("button", { name: "Reading queue", exact: true }).click();
        await expect(main.getByRole("link", { name: "Queued article", exact: true })).toBeVisible();
        await expect(main.getByRole("link", { name: "Latest note", exact: true })).toHaveCount(0);
        await page.getByRole("button", { name: "All Views", exact: true }).click();
        page.once("dialog", (dialog) => dialog.accept());
        await page.getByRole("button", { name: "Delete Reading queue", exact: true }).click();
        await expect(page.getByRole("button", { name: "Reading queue", exact: true })).toHaveCount(0);
        await page.reload();
        await expect(page.getByRole("button", { name: "My recent notes", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Reading queue", exact: true })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Add starter Views", exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Add starter Views", exact: true }).click();
        await expect(page.getByRole("button", { name: "Reading queue", exact: true })).toHaveCount(1);
        await expect(page.getByRole("button", { name: "My recent notes", exact: true })).toHaveCount(1);
    });

    test("saves the filters of the picker as a View that finds the same notes after a reload", async ({
        cleanPage: page,
    }) => {
        await goHome(page);
        await seedNotes(page, [
            {
                id: "matching",
                title: "Matching article",
                tags: [escapedTag, "reading"],
                noteType: "read-it-later",
                filePath: `${folder}/a.md`,
                updatedAt: "2026-10-14T15:00:00Z",
            },
            {
                id: "old",
                title: "Old article",
                tags: [escapedTag, "reading"],
                noteType: "read-it-later",
                filePath: `${folder}/old.md`,
                updatedAt: "2026-10-13T15:00:00Z",
            },
            { id: "wrong-type", title: "Normal note", tags: [escapedTag, "reading"], filePath: `${folder}/note.md` },
        ]);

        await page.keyboard.press("ControlOrMeta+k");
        const picker = page.getByRole("dialog", { name: "Find a note" });
        await picker.getByRole("combobox").fill("tag:reading type:read-it-later after:2026-10-14");
        await expect(picker.getByRole("option", { name: /Matching article/ })).toBeVisible();
        await expect(picker.getByRole("option", { name: /Old article/ })).toHaveCount(0);
        await expect(picker.getByRole("option", { name: /Normal note/ })).toHaveCount(0);

        await picker.getByRole("option", { name: /Save these filters as a View/ }).click();
        const prompt = page.getByRole("dialog", { name: "Save as View" });
        await prompt.getByRole("textbox").fill("Fresh reading");
        await prompt.getByRole("button", { name: /Confirm|Save|OK/ }).click();
        await expect(page).toHaveURL(/\/views\/[^/]+$/);

        const main = page.getByRole("main");
        await expect(page.getByTitle("View title", { exact: true })).toHaveValue("Fresh reading");
        await expect(main.getByRole("link", { name: "Matching article", exact: true })).toBeVisible();
        await expect(main.getByRole("link", { name: "Old article", exact: true })).toHaveCount(0);
        await page.reload();
        await expect(main.getByRole("link", { name: "Matching article", exact: true })).toBeVisible();
        await expect(main.getByRole("link", { name: "Normal note", exact: true })).toHaveCount(0);
    });
});
