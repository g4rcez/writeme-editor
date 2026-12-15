import type { Page } from "@playwright/test";
import { createNote, expect, goHome, test } from "./fixtures";

type Shown = { title: string; body: string; click: () => void };

const stubNotifications = (page: Page) =>
    page.addInitScript(() => {
        const shown: Array<unknown> = [];
        Reflect.set(window, "__shown", shown);
        class StubNotification {
            static permission = "granted";
            static requestPermission = async () => "granted";
            constructor(title: string, options: { body: string }) {
                const entry = { title, body: options.body, click: () => {} };
                shown.push(entry);
                this.addEventListener = (_: string, listener: () => void) => {
                    entry.click = listener;
                };
            }
            addEventListener: (type: string, listener: () => void) => void;
        }
        Object.defineProperty(window, "Notification", { configurable: true, value: StubNotification });
    });

const shown = (page: Page) =>
    page.evaluate(() => (Reflect.get(window, "__shown") as Array<Shown>).map(({ title, body }) => ({ title, body })));

/** A local time some minutes from now, as the date input and the task line write it. */
const inMinutes = (page: Page, minutes: number) =>
    page.evaluate((offset) => {
        const date = new Date(Date.now() + offset * 60_000);
        const two = (value: number) => String(value).padStart(2, "0");
        const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
        const time = `${two(date.getHours())}:${two(date.getMinutes())}`;
        return { input: `${day}T${time}`, token: `⏰ ${day} ${time}` };
    }, minutes);

/** Moves the clock that the reminder check reads. Playwright's fake clock breaks the dates that storage returns. */
const passMinutes = (page: Page, minutes: number) =>
    page.evaluate((offset) => {
        const now = Date.now.bind(Date);
        Date.now = () => now() + offset * 60_000;
    }, minutes);

const save = async (page: Page) => {
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.locator(".writeme-editor-status-bar output").first()).toHaveText("Saved", { timeout: 15_000 });
};

const contentOf = (page: Page, id: string) =>
    page.evaluate(async (noteId) => {
        const path = "/packages/editor/src/store/repositories/index.ts";
        const { repositories } = await import(path);
        return (await repositories.notes.getOne(noteId))?.content as string;
    }, id);

test.describe("task reminders", () => {
    test("notifies when a task's reminder comes due and opens the task", async ({ cleanPage: page }, testInfo) => {
        await stubNotifications(page);
        await goHome(page);
        const url = await createNote(page, "Errands");
        const id = url.split("/").pop()!;
        const editor = page.locator(`#editor-container-${id} .ProseMirror`);
        await editor.click();

        const first = await inMinutes(page, 10);
        const second = await inMinutes(page, 20);
        await page.keyboard.type("[ ] call mom");
        await page.keyboard.type(" /Reminder");
        await page.getByRole("option", { name: /^Reminder/ }).click();
        const dialog = page.getByRole("dialog", { name: "Reminder" });
        await dialog.getByTitle("Remind me at").fill(first.input);
        await dialog.getByRole("button", { name: "Save" }).click();
        const chip = editor.locator(".writeme-reminder");
        await expect(chip).toHaveText(first.token);
        await save(page);
        expect(await contentOf(page, id)).toContain(`- [ ] call mom ${first.token}`);
        await page.screenshot({ path: testInfo.outputPath("reminder.png") });

        await chip.click();
        await expect(dialog.getByTitle("Remind me at")).toHaveValue(first.input);
        await dialog.getByTitle("Remind me at").fill(second.input);
        await dialog.getByRole("button", { name: "Save" }).click();
        await save(page);

        await page.goto("/tasks");
        await expect(page.getByRole("region", { name: "Open tasks", exact: true })).toContainText(second.token);
        expect(await shown(page)).toEqual([]);
        await passMinutes(page, 21);
        await expect.poll(() => shown(page), { timeout: 20_000 }).toEqual([{ title: "call mom", body: "Errands" }]);
        await page.evaluate(() => (Reflect.get(window, "__shown") as Array<Shown>)[0]!.click());
        await expect(page).toHaveURL(new RegExp(`/note/${id}\\?task=0`));
        await expect(editor.locator(".writeme-reminder-overdue")).toHaveText(second.token);
        await editor.locator(".writeme-reminder").click();
        await dialog.getByRole("button", { name: "Remove" }).click();
        await save(page);
        expect((await contentOf(page, id)).trim()).toBe("- [ ] call mom");

        // A reminder that was raised stays quiet after a reload.
        await page.reload();
        await expect(editor).toContainText("call mom", { timeout: 30_000 });
        expect(await shown(page)).toEqual([]);
    });
});
