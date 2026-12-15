import type { Page } from "@playwright/test";
import { createNote as createEditorNote, expect, runCommand, test } from "./fixtures";

const openAllNotes = async (page: Page): Promise<void> => {
    await runCommand(page, "All notes");
    await expect(page).toHaveURL(/\/notes$/);
};

const sequence = async (page: Page, ...keys: Array<string>): Promise<void> => {
    await page.keyboard.press("ControlOrMeta+;");
    for (const key of keys) {await page.keyboard.press(key);}
};

const createNote = async (page: Page, title: string): Promise<void> => {
    await sequence(page, "g", "h");
    await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
    await createEditorNote(page, title);
    await openAllNotes(page);
};

const openTrash = async (page: Page) => {
    await sequence(page, "f", "x");
    const trash = page.getByRole("dialog", { name: "Trash" });
    await expect(trash).toBeVisible();
    return trash;
};

test.describe("Trash / soft-delete", () => {
    test.beforeEach(async ({ cleanPage }) => {
        await cleanPage.goto("/");
        await expect(cleanPage.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible();
    });

    test("deleting a note moves it to trash and hides it from the list", async ({ cleanPage: page }) => {
        await createNote(page, "Note to trash");

        const row = page.getByTestId("virtuoso-item-list").getByRole("link", { name: "Note to trash" });
        await expect(row).toBeVisible();

        await page.getByRole("button", { name: "Move to Trash" }).click();

        await expect(row).toBeHidden();
        await expect(page.getByText(/moved to Trash/)).toBeVisible();
    });

    test("undo toast restores the note to the list", async ({ cleanPage: page }) => {
        await createNote(page, "Note to undo");

        await page.getByRole("button", { name: "Move to Trash" }).click();

        const undoButton = page.getByRole("button", { name: "Undo", exact: true });
        await expect(undoButton).toBeVisible();
        await undoButton.click();

        await expect(page.getByTestId("virtuoso-item-list").getByRole("link", { name: "Note to undo" })).toBeVisible();
    });

    test("deleted note appears in the Trash list", async ({ cleanPage: page }) => {
        await createNote(page, "Trashed note");

        await page.getByRole("button", { name: "Move to Trash" }).click();
        await expect(page.getByTestId("virtuoso-item-list").getByRole("link", { name: "Trashed note" })).toBeHidden();

        const trash = await openTrash(page);
        await expect(trash.getByRole("option", { name: /Trashed note/ })).toBeVisible();
    });

    test("restore from the Trash list returns the note to the all-notes list", async ({ cleanPage: page }) => {
        await createNote(page, "Restorable note");

        await page.getByRole("button", { name: "Move to Trash" }).click();

        const trash = await openTrash(page);
        const row = trash.getByRole("option", { name: /Restorable note/ });
        await expect(row).toBeVisible();
        await row.click();
        await expect(row).toHaveCount(0);
        await page.keyboard.press("Escape");

        await openAllNotes(page);
        await expect(
            page.getByTestId("virtuoso-item-list").getByRole("link", { name: "Restorable note" }),
        ).toBeVisible();
    });

    test("there is no way to delete permanently from the Trash list", async ({ cleanPage: page }) => {
        await createNote(page, "No permanent delete");

        await page.getByRole("button", { name: "Move to Trash" }).click();

        const trash = await openTrash(page);
        await expect(trash.getByRole("option", { name: /No permanent delete/ })).toBeVisible();
        await expect(trash.getByText(/Delete permanently/)).toHaveCount(0);
        await expect(page.getByTitle("Delete permanently")).toHaveCount(0);
    });

    test("Empty Trash removes all trashed notes", async ({ cleanPage: page }) => {
        await createNote(page, "Trash item one");
        await page.getByRole("button", { name: "Move to Trash" }).click();
        await expect(page.getByTestId("virtuoso-item-list").getByRole("link", { name: "Trash item one", exact: true })).toBeHidden();

        await createNote(page, "Trash item two");
        await page.getByRole("button", { name: "Move to Trash", exact: true }).click();
        await expect(page.getByTestId("virtuoso-item-list").getByRole("link", { name: "Trash item two", exact: true })).toBeHidden();

        const trash = await openTrash(page);
        await expect(trash.getByRole("option", { name: /Trash item one/ })).toBeVisible();
        await expect(trash.getByRole("option", { name: /Trash item two/ })).toBeVisible();

        await trash.getByRole("option", { name: /Empty the Trash/ }).click();
        const confirmDialog = page.getByRole("dialog", { name: "Empty Trash", exact: true });
        await expect(confirmDialog).toBeVisible();
        await confirmDialog.getByRole("button", { name: "Empty Trash" }).click();

        await expect(trash.getByText("The Trash is empty.")).toBeVisible();
    });
});
