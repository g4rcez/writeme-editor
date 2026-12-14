import type { Page } from "@playwright/test";
import { expect, goHome, test } from "./fixtures";

const seed = async (page: Page) =>
    page.evaluate(async () => {
        const storePath = "/packages/editor/src/store/global.store.ts";
        const notePath = "/packages/editor/src/store/note.ts";
        const viewPath = "/packages/editor/src/store/repositories/entities/view.ts";
        const { globalDispatch, repositories } = await import(storePath);
        const { Note } = await import(notePath);
        const { View } = await import(viewPath);
        const books = [
            { id: "dune", title: "Dune", yaml: "status: reading\nrating: 5" },
            { id: "emma", title: "Emma", yaml: "status: done\nrating: 3" },
            { id: "plain", title: "Plain note", yaml: "" },
        ];
        for (const book of books) {
            const content = book.yaml ? `---\n${book.yaml}\n---\n\nText of ${book.title}` : "No properties";
            await repositories.notes.save(Note.parse({ id: book.id, title: book.title, content }));
        }
        globalDispatch.notes(await repositories.notes.getAll());
        const now = new Date();
        await repositories.views.save(
            new View("books", "Books", "WHERE properties.status != null ORDER BY title", [{ field: "title", label: "Title" }], "table", null, "ASC", {}, now, now),
        );
    });

const contentOf = (page: Page, id: string) =>
    page.evaluate(async (noteId) => {
        const path = "/packages/editor/src/store/repositories/index.ts";
        const { repositories } = await import(path);
        return (await repositories.notes.getOne(noteId))?.content as string;
    }, id);

test.describe("views over properties", () => {
    test("filters by a property and edits it from the table, cards and board", async ({ cleanPage: page }, testInfo) => {
        await goHome(page);
        await seed(page);
        await page.goto("/views/books");
        const main = page.getByRole("main");
        await expect(main.getByRole("link", { name: "Dune", exact: true })).toBeVisible();
        await expect(main.getByRole("link", { name: "Plain note", exact: true })).toHaveCount(0);

        await main.getByRole("button", { name: "Columns" }).click();
        await page.getByRole("checkbox", { name: "rating" }).check();
        await page.getByRole("checkbox", { name: "status" }).check();
        await page.keyboard.press("Escape");

        const table = main.getByRole("table");
        const emmaRating = table.getByRole("row", { name: /Emma/ }).getByLabel("rating value");
        await emmaRating.fill("4");
        await emmaRating.press("Enter");
        await expect.poll(() => contentOf(page, "emma")).toBe("---\nstatus: done\nrating: 4\n---\n\nText of Emma");

        await main.getByRole("button", { name: "Visual Filters" }).click();
        await main.getByTitle("Field").selectOption({ label: "rating" });
        await main.getByTitle("Operator").selectOption(">");
        await main.getByTitle("Value", { exact: true }).fill("4");
        await expect(main.getByRole("link", { name: "Emma", exact: true })).toHaveCount(0);
        await main.getByTitle("Value", { exact: true }).fill("3");
        await expect(main.getByRole("link", { name: "Emma", exact: true })).toBeVisible();

        const layout = main.getByRole("group", { name: "Layout" });
        await layout.getByRole("button", { name: "Cards" }).click();
        await expect(main.getByRole("article", { name: "Dune" })).toContainText("reading");

        await layout.getByRole("button", { name: "Board" }).click();
        await main.getByLabel("Group by").selectOption("status");
        const done = main.getByRole("region", { name: "done" });
        const card = main.getByRole("region", { name: "reading" }).getByRole("article", { name: "Dune" });
        await expect(card).toBeVisible();
        const from = (await card.boundingBox())!;
        const to = (await done.boundingBox())!;
        await page.mouse.move(from.x + from.width / 2, from.y + from.height - 8);
        await page.mouse.down();
        await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 12 });
        await page.mouse.up();
        await expect(done.getByRole("article", { name: "Dune" })).toBeVisible();
        await expect.poll(() => contentOf(page, "dune")).toBe("---\nstatus: done\nrating: 5\n---\n\nText of Dune");
        await page.screenshot({ path: testInfo.outputPath("board.png") });

        await page.reload();
        await expect(layout.getByRole("button", { name: "Board" })).toHaveAttribute("aria-pressed", "true", {
            timeout: 30_000,
        });
        await expect(done.getByRole("article", { name: "Dune" })).toBeVisible();
        // The saved query still applies once it has run.
        await expect(main.getByRole("article", { name: "Plain note" })).toHaveCount(0);
        await expect(main.getByRole("article")).toHaveCount(2);
    });
});
