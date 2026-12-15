import type { Page } from "@playwright/test";
import { createNote as createEmptyNote, expect, goHome, test } from "./fixtures";

test.describe.configure({ timeout: 90_000 });

async function createNote(
    page: Page,
    title: string,
    content = "",
    mode: "Formatted" | "Markdown" = "Formatted",
): Promise<string> {
    let url: string;
    if (mode === "Markdown") {
        const previousUrl = page.url();
        await page
            .getByRole("main")
            .getByRole("button", { name: /^New note/ })
            .first()
            .click();
        const dialog = page.getByRole("dialog", { name: /Create new note/i });
        await dialog.getByTitle("Note title").fill(title);
        await dialog.getByRole("button", { name: /^Create/ }).click();
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(
            (currentUrl) => /\/note\/[^/]+$/.test(currentUrl.pathname) && currentUrl.href !== previousUrl,
        );
        url = page.url();
    } else {
        url = await createEmptyNote(page, title);
    }
    const editor = page.getByRole("textbox", {
        name: mode === "Markdown" ? "Markdown note editor" : "Note editor",
        exact: true,
    });
    await expect(editor).toBeVisible({ timeout: 30_000 });
    if (mode === "Formatted") {await expect(editor).toHaveAttribute("contenteditable", "true");}
    if (content) {
        await editor.focus();
        await editor.pressSequentially(content);
        await expect(page.locator(".writeme-editor-status-bar output").first()).toHaveText("Saved", {
            timeout: 15_000,
        });
        await page.reload();
        await expect(editor).toBeVisible({ timeout: 30_000 });
    }
    return url;
}

type StoredNote = {
    noteType?: string;
    id: string;
    title: string;
    content: string;
    metadata: Record<string, unknown>;
    updatedAt: Date;
    deletedAt?: Date;
};

async function storedNotes(page: Page): Promise<Array<StoredNote>> {
    return page.evaluate(async () => {
        const request = indexedDB.open("writeme");
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        try {
            const read = db.transaction("notes").objectStore("notes").getAll();
            return await new Promise<Array<StoredNote>>((resolve, reject) => {
                read.onsuccess = () => resolve(read.result);
                read.onerror = () => reject(read.error);
            });
        } finally {
            db.close();
        }
    });
}

async function changeStoredNote(page: Page, id: string, patch: Partial<StoredNote>): Promise<void> {
    await page.evaluate(
        async ({ id, patch }) => {
            const request = indexedDB.open("writeme");
            const db = await new Promise<IDBDatabase>((resolve, reject) => {
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            const transaction = db.transaction("notes", "readwrite");
            const store = transaction.objectStore("notes");
            const read = store.get(id);
            read.onsuccess = () => store.put({ ...read.result, ...patch, updatedAt: new Date() });
            await new Promise<void>((resolve, reject) => {
                transaction.oncomplete = () => resolve();
                transaction.onerror = () => reject(transaction.error);
            });
            db.close();
        },
        { id, patch },
    );
}

/** The Links list of the open note, which holds what the context pane held: links, backlinks, mentions and unresolved references. */
async function openLinks(page: Page) {
    await page.keyboard.press("ControlOrMeta+;");
    await page.keyboard.press("f");
    await page.keyboard.press("l");
    const links = page.getByRole("dialog", { name: "Links and backlinks" });
    await expect(links).toBeVisible();
    return links;
}

async function storedNote(page: Page, title: string): Promise<StoredNote> {
    const note = (await storedNotes(page)).find((candidate) => candidate.title === title);
    if (!note) {throw new Error(`No stored note called ${title}`);}
    return note;
}

test("creates a missing target once and immediately resolves repeated references", async ({ cleanPage: page }) => {
    await goHome(page);
    await createNote(page, "Missing source", "See [[New target]] and [[New target]].");
    const links = await openLinks(page);
    await expect(links.getByText("Unresolved references")).toBeVisible();
    await page.keyboard.press("Alt+n");
    await expect(links.getByRole("option", { name: /New target.*Unresolved/ })).toHaveCount(0);
    await expect
        .poll(async () => (await storedNotes(page)).filter((note) => note.title === "New target").length)
        .toBe(1);
    await expect(links.getByText("Links from this note")).toBeVisible();
    await expect(links.getByRole("option", { name: /New target/ })).toBeVisible();
});

test("rejects escaping targets and creates vault-root references inside the workspace", async ({ cleanPage: page }) => {
    await goHome(page);
    await createNote(page, "Safe connections", "[[../Outside]] and [[/Folder/New.md]]");
    const links = await openLinks(page);
    const invalid = links.getByRole("option", { name: /\[\[\.\.\/Outside\]\]/ });
    await invalid.click();
    await page.keyboard.press("Alt+n");
    await expect(page.getByText("inside the workspace")).toBeVisible();
    expect((await storedNotes(page)).map((note) => note.title)).toEqual(["Safe connections"]);

    const valid = links.getByRole("option", { name: /\[\[\/Folder\/New\.md\]\]/ });
    await valid.click();
    await page.keyboard.press("Alt+n");
    await expect(valid).toHaveCount(0);
    expect((await storedNotes(page)).some((note) => note.title === "Folder/New")).toBe(true);
});

test("links one mention of a title or an alias from another note, and keeps it after a reload", async ({
    cleanPage: page,
}) => {
    await goHome(page);
    const targetUrl = await createNote(page, "Café");
    const target = await storedNote(page, "Café");
    await changeStoredNote(page, target.id, { metadata: { aliases: ["Coffee plan"] } });
    await createNote(page, "Mention source", "Review Café and Coffee plan, then Café. Ignore `Café` and [[Café]].");
    await page.goto(targetUrl);
    const links = await openLinks(page);
    await expect(links.getByText("Unlinked mentions")).toBeVisible();
    const mentions = links.getByRole("option").filter({ has: page.getByText("Mention", { exact: true }) });
    await expect(mentions).toHaveCount(3);
    await mentions.nth(1).hover();
    await expect(mentions.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Alt+l");
    await expect(mentions).toHaveCount(2);
    const saved = await storedNote(page, "Mention source");
    expect(saved.content).toContain("[Coffee plan](/note/" + target.id);
    expect(saved.content).toContain("Review Café");
    await page.reload();
    expect((await storedNote(page, "Mention source")).content).toBe(saved.content);
});

test("shows distinct choices for ambiguous titles and repairs the reference to the one chosen", async ({
    cleanPage: page,
}) => {
    await goHome(page);
    await createNote(page, "Shared");
    const original = await storedNote(page, "Shared");
    await createNote(page, "Other");
    const other = await storedNote(page, "Other");
    await changeStoredNote(page, other.id, { title: "Shared" });
    await createNote(page, "Ambiguous source", "[[Shared]]");
    const links = await openLinks(page);
    await expect(links.getByText("More than one matching note.")).toBeVisible();
    const choices = links.getByRole("option", { name: /Link to Shared/ });
    await expect(choices).toHaveCount(2);
    await choices.first().click();
    await expect
        .poll(
            async () => {
                const { content } = await storedNote(page, "Ambiguous source");
                return content.includes(original.id) || content.includes(other.id);
            },
            { timeout: 15_000 },
        )
        .toBe(true);
});

test("keeps the Links list inside a narrow window and closes it with Escape", async ({ cleanPage: page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await goHome(page);
    await createNote(page, "Narrow source", "See [[Narrow target]].");
    const links = await openLinks(page);
    const bounds = await links.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.width).toBeLessThanOrEqual(390);
    await page.keyboard.press("Escape");
    await expect(links).toBeHidden();
    await expect(page.getByRole("textbox", { name: "Note editor", exact: true })).toBeFocused();
});
