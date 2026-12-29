import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { createNote, expect, goHome, test } from "./fixtures";

const elementsOf = (page: Page, id: string) =>
    page.evaluate(async (noteId) => {
        const path = "/packages/editor/src/store/repositories/index.ts";
        const { repositories } = await import(path);
        const content = (await repositories.notes.getOne(noteId))?.content as string;
        const json = content.match(/```json\n([\s\S]*?)\n```/)?.[1];
        return json ? (JSON.parse(json).elements as Array<{ type: string; link?: string; isDeleted?: boolean }>) : [];
    }, id);

const createCanvas = (page: Page) =>
    page.evaluate(async () => {
        const storePath = "/packages/editor/src/store/global.store.ts";
        const notePath = "/packages/editor/src/store/note.ts";
        const drawingPath = "/packages/editor/src/lib/excalidraw-note.ts";
        const { globalDispatch, repositories } = await import(storePath);
        const { Note, NoteType } = await import(notePath);
        const { buildExcalidrawNoteContent } = await import(drawingPath);
        await repositories.notes.save(Note.parse({ id: "board", title: "Board", noteType: NoteType.excalidraw, content: buildExcalidrawNoteContent() }));
        globalDispatch.notes(await repositories.notes.getAll());
    });

test.describe("canvas note cards", () => {
    test("adds a live note card, keeps it, opens the note and exchanges JSON Canvas", async ({ cleanPage: page }, testInfo) => {
        await goHome(page);
        const duneUrl = await createNote(page, "Dune", "The spice must flow");
        const duneId = duneUrl.split("/").pop()!;
        await goHome(page);
        await createCanvas(page);
        await page.goto("/note/board");

        const toolbar = page.getByRole("toolbar", { name: "Canvas" });
        await toolbar.getByRole("button", { name: "Add note card" }).click();
        const dialog = page.getByRole("dialog", { name: "Add note card" });
        await dialog.getByRole("button", { name: "Dune" }).click();
        const card = page.getByRole("article", { name: "Note card Dune" });
        await expect(card).toContainText("The spice must flow", { timeout: 15_000 });
        await expect.poll(async () => (await elementsOf(page, "board")).map((e) => e.link)).toEqual([`writeme://note/${duneId}`]);
        await page.screenshot({ path: testInfo.outputPath("canvas.png") });

        const download = page.waitForEvent("download");
        await toolbar.getByRole("button", { name: "Export .canvas" }).click();
        const file = await download;
        expect(file.suggestedFilename()).toBe("Board.canvas");
        const exported = JSON.parse(await readFile((await file.path())!, "utf8"));
        expect(exported.nodes).toEqual([expect.objectContaining({ type: "file", file: "Dune.md", width: 360, height: 260 })]);

        await page.getByLabel("Canvas file").setInputFiles({
            name: "ideas.canvas",
            mimeType: "application/json",
            buffer: Buffer.from(
                JSON.stringify({
                    nodes: [
                        { id: "idea", type: "text", text: "Sandworms", x: 600, y: 0, width: 200, height: 100 },
                        { id: "again", type: "file", file: "Dune.md", x: 600, y: 300, width: 300, height: 200 },
                    ],
                    edges: [{ id: "link", fromNode: "again", toNode: "idea" }],
                }),
            ),
        });
        await expect.poll(async () => (await elementsOf(page, "board")).map((e) => e.type).sort()).toEqual(["arrow", "embeddable", "embeddable", "rectangle", "text"]);

        await page.reload();
        await expect(page.getByRole("article", { name: "Note card Dune" })).toHaveCount(2, { timeout: 30_000 });
        // Excalidraw lets a card take clicks only after a click in its middle.
        // The card added in the app overlaps the imported one, so the last card is the one that is fully in view.
        const visible = page.getByRole("article", { name: "Note card Dune" }).last();
        const box = (await visible.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await visible.getByRole("button", { name: "Open" }).click();
        await expect(page).toHaveURL(duneUrl);
    });

    test("makes a card from a file dragged out of the workspace tree", async ({ cleanPage: page }) => {
        await goHome(page);
        await createCanvas(page);
        await page.evaluate(async () => {
            const storePath = "/packages/editor/src/store/global.store.ts";
            const notePath = "/packages/editor/src/store/note.ts";
            const { globalDispatch, repositories } = await import(storePath);
            const { Note } = await import(notePath);
            await repositories.notes.save(Note.parse({ id: "plan", title: "Plan", filePath: "/vault/Plan.md", content: "Step one" }));
            globalDispatch.notes(await repositories.notes.getAll());
        });
        await page.goto("/note/board");
        await expect(page.getByRole("toolbar", { name: "Canvas" })).toBeVisible();
        const canvas = page.locator(".excalidraw__canvas.interactive");
        await expect(canvas).toBeVisible();

        const data = await page.evaluateHandle(() => {
            const transfer = new DataTransfer();
            transfer.setData("application/x-writeme-tree-node-path", "/vault/Plan.md");
            return transfer;
        });
        const box = (await canvas.boundingBox())!;
        const at = { dataTransfer: data, clientX: box.x + 300, clientY: box.y + 250 };
        await canvas.dispatchEvent("dragover", at);
        await canvas.dispatchEvent("drop", at);

        await expect(page.getByRole("article", { name: "Note card Plan" })).toContainText("Step one", { timeout: 15_000 });
    });
});
