import { createNote, expect, goHome, openExplorer, runCommand, test } from "./fixtures";

test.describe("Favorites", () => {
    test("favorites a note with a command and removes it from the favorites list", async ({ cleanPage: page }) => {
        await goHome(page);
        await createNote(page, "Favorite workflow note");

        await runCommand(page, "Add current note as favorite");

        await page.reload();
        await expect(page).toHaveURL(/\/note\/[^/]+$/);
        await page.keyboard.press("ControlOrMeta+;");
        await page.keyboard.press("f");
        await page.keyboard.press("s");
        const favorites = page.getByRole("dialog", { name: "Favorites" });
        const favorite = favorites.getByRole("option", { name: /Favorite workflow note/ });
        await expect(favorite).toBeVisible();

        await page.keyboard.press("Alt+f");
        await expect(favorite).toHaveCount(0);
        await expect(favorites.getByText(/No favorites yet/)).toBeVisible();
    });

    test("the favorite key adds the note, and the same key removes it", async ({ cleanPage: page }) => {
        await goHome(page);
        await createNote(page, "Toggled favorite");
        const star = page.getByRole("complementary", { name: "Explorer" }).getByRole("button", { name: /^(Uns|S)tar Toggled favorite$/ });
        const pressFavorite = async (): Promise<void> => {
            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("m");
            await page.keyboard.press("f");
        };

        await pressFavorite();
        await expect(star).toHaveAttribute("aria-pressed", "true");
        await pressFavorite();
        await expect(star).toHaveAttribute("aria-pressed", "false");
    });

    test("stars a note from the explorer list", async ({ cleanPage: page }) => {
        await goHome(page);
        await createNote(page, "Starred in the list");

        await openExplorer(page);
        const star = page.getByRole("complementary", { name: "Explorer" }).getByRole("button", { name: "Star Starred in the list" });
        await star.click();
        await expect(page.getByRole("button", { name: "Unstar Starred in the list" })).toHaveAttribute("aria-pressed", "true");
    });
});
