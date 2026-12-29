import { test, expect, type Page } from "./fixtures";
import { readFile } from "node:fs/promises";

async function importMarkdown(page: Page, title: string, content: string): Promise<void> {
    await page.getByLabel("Import Markdown file", { exact: true }).setInputFiles({
        name: `${title}.md`,
        mimeType: "text/markdown",
        buffer: Buffer.from(content),
    });
    await expect(page).toHaveURL(/#\/note\//);
    await expect(page.locator(".ProseMirror").first()).toContainText(content);
}

test("mobile shell has accessible touch controls and omits AI", async ({ page }) => {
    const errors: Array<string> = [];
    const aiRequests: Array<string> = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
        if (/localhost:4079|api\.openai\.com|api\.anthropic\.com/.test(request.url())) {aiRequests.push(request.url());}
    });
    await page.goto("/");
    await expect(page).toHaveURL(/#\/notes$/);
    await expect(page.getByRole("heading", { name: "Notes", exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/platform-mobile/);
    await expect(page.getByRole("button", { name: "Ask AI", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open workspace menu", exact: true })).toHaveCount(0);
    const tabbar = page.getByRole("navigation", { name: "Primary", exact: true });
    await expect(tabbar.getByRole("button")).toHaveCount(4);
    for (const control of [
        ...(await tabbar.getByRole("button").all()),
        page.locator(".writeme-phone-header").getByRole("button", { name: "New note", exact: true }),
        page.locator(".writeme-phone-header").getByRole("button", { name: "Import Markdown", exact: true }),
    ]) {
        const bounds = await control.boundingBox();
        expect(bounds?.height).toBeGreaterThanOrEqual(44);
        expect(bounds?.width).toBeGreaterThanOrEqual(44);
    }
    await tabbar.getByRole("button", { name: "More", exact: true }).click();
    const more = page.getByRole("dialog", { name: "More", exact: true });
    await expect(more.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
    await expect(more.getByRole("link", { name: "Workspace AI", exact: true })).toHaveCount(0);
    await expect(more.getByRole("button", { name: "Import PDF", exact: true })).toBeVisible();
    await page.goto("/#/settings/ai");
    await expect(page.getByRole("heading", { name: "Not found", exact: true })).toBeVisible();
    for (const route of ["chat", "oauth/callback", "terminal/example", "folder"]) {
        await page.goto(`/#/${route}`);
        // Disabled routes redirect home, and the phone shell's home is the note list.
        await expect(page).toHaveURL(/#\/notes$/);
    }
    expect(errors).toEqual([]);
    expect(aiRequests).toEqual([]);
});

test("imports, edits, saves on backgrounding and exports a note offline", async ({ page }) => {
    await page.goto("/");
    await importMarkdown(page, "Mobile note", "Original text");
    const editor = page.locator(".ProseMirror").first();
    await editor.click();
    await editor.press("End");
    await editor.pressSequentially(" saved on pause");
    await page.evaluate(() => window.dispatchEvent(new Event("writeme:mobile-pause")));
    await expect(page.locator(".writeme-editor-status-bar output").first()).toHaveText("Saved");
    const noteUrl = page.url();
    await page.reload();
    await expect(page).toHaveURL(noteUrl);
    await expect(editor).toContainText("saved on pause");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export note", exact: true }).click();
    expect((await download).suggestedFilename()).toBe("Mobile note.md");
    // a native app carries its files: cut the network, but keep serving the parts of the app that load later
    const origin = new URL(page.url()).origin;
    await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        return url.origin === origin && url.pathname.startsWith("/assets/")
            ? route.continue()
            : route.abort("internetdisconnected");
    });
    await page.getByRole("button", { name: "New note", exact: true }).first().click();
    const dialog = page.getByRole("dialog", { name: "Create new note" });
    await dialog.getByTitle("Note title").fill("Offline note");
    await dialog.getByRole("button", { name: /^Create/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(noteUrl);
    await expect(editor).toBeVisible();
    await expect(editor).not.toContainText("Original text");
    await editor.fill("Written offline");
    await page.evaluate(() => window.dispatchEvent(new Event("writeme:mobile-pause")));
    await expect(page.locator(".writeme-editor-status-bar output").first()).toHaveText("Saved");
    const header = page.locator(".writeme-phone-header");
    expect(await header.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: `artifacts/playwright/mobile/${test.info().project.name}-editor.png` });
});

test("backup round trip preserves notes and PDF bytes and excludes AI", async ({ page, browser }) => {
    await page.goto("/");
    await importMarkdown(page, "Backed up note", "Keep this content");
    await page.evaluate(async () => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open("writeme");
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        await new Promise<void>((resolve, reject) => {
            const tx = database.transaction(["pdfAssets", "aiCredentials"], "readwrite");
            tx.objectStore("pdfAssets").put({ id: "mobile-pdf", data: new TextEncoder().encode("PDF bytes") });
            tx.objectStore("aiCredentials").put({ adapterId: "openai", apiKey: "must-not-export" });
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(new Error(tx.error?.message ?? "Transaction aborted"));
            tx.onerror = (event) => {
                if (event.target instanceof IDBRequest) {
                    reject(new Error(`${event.target.error?.name}: ${event.target.error?.message}`));
                }
            };
        });
        database.close();
    });
    await page.goto("/#/settings/backup");
    const pendingDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export backup" }).click();
    const download = await pendingDownload;
    const filename = await download.path();
    expect(filename).not.toBeNull();
    if (!filename) {throw new Error("Backup download is missing.");}
    const context = await browser.newContext();
    const restored = await context.newPage();
    await restored.goto("/#/settings/backup");
    await restored.getByLabel("Backup file", { exact: true }).setInputFiles(filename);
    await expect(restored.getByText("Backup restored. Reload to open the imported notes.")).toBeVisible();
    await restored.getByRole("button", { name: "Reload library" }).click();
    const contents = await restored.evaluate(async () => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open("writeme");
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        const read = <T>(table: string): Promise<Array<T>> =>
            new Promise((resolve, reject) => {
                const request = database.transaction(table).objectStore(table).getAll();
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
        const notes = await read<{ title: string; content: string }>("notes");
        const assets = await read<{ data: Uint8Array }>("pdfAssets");
        const credentials = await read<unknown>("aiCredentials");
        const bytes = new TextDecoder().decode(assets[0]?.data);
        database.close();
        return { notes, bytes, credentials };
    });
    expect(
        contents.notes.some((note) => note.title === "Backed up note" && note.content.includes("Keep this content")),
    ).toBe(true);
    expect(contents.bytes).toBe("PDF bytes");
    expect(contents.credentials).toEqual([]);
    await restored.getByLabel("Backup file", { exact: true }).setInputFiles(filename);
    await expect(restored.getByRole("alert").last()).toBeVisible();
    await context.close();
});

test("malformed backups show a recoverable error", async ({ page }) => {
    await page.goto("/#/settings/backup");
    await page.getByLabel("Backup file", { exact: true }).setInputFiles({
        name: "invalid.json",
        mimeType: "application/json",
        buffer: Buffer.from('{"notes":[]}'),
    });
    await expect(page.getByRole("alert").last()).toBeVisible();
    await expect(page.getByRole("button", { name: "Restore backup" })).toBeEnabled();
});

test("exports live Markdown and saves it when backgrounded", async ({ page }) => {
    await page.goto("/");
    await importMarkdown(page, "Markdown note", "Raw original");
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    const editor = page.getByRole("textbox", { name: "Markdown note editor", exact: true });
    await editor.fill("# Live Markdown\n\nCurrent edit");
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export note", exact: true }).click();
    const filename = await (await pending).path();
    if (!filename) {throw new Error("Exported note is missing.");}
    expect(await readFile(filename, "utf8")).toBe("# Live Markdown\n\nCurrent edit");
    await page.evaluate(() => window.dispatchEvent(new Event("writeme:mobile-pause")));
    await expect(page.locator(".writeme-editor-status-bar output").first()).toHaveText("Saved");
    await page.reload();
    await expect(editor).toContainText("Current edit");
    await page.goto("/#/settings/backup");
    await expect(page.getByRole("button", { name: "Export note", exact: true })).toHaveCount(0);
});

test("Markdown import preserves handwritten note frontmatter", async ({ page }) => {
    await page.goto("/");
    const content =
        '---\ntype: freehand\nview: freehand\nschemaVersion: 1\n---\n\n```json\n{"version":1,"paper":"lined","pages":[{"strokes":[]}]}\n```\n';
    await page.getByLabel("Import Markdown file", { exact: true }).setInputFiles({
        name: "Notebook.md",
        mimeType: "text/markdown",
        buffer: Buffer.from(content),
    });
    await expect(page.getByLabel("Handwritten notebook", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Handwritten notebook", { exact: true })).toBeVisible();
});

test("tablet-width windows keep the desktop layout instead of the phone shell", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/");
    await expect(page.locator(".writeme-app-header")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Primary", exact: true })).toHaveCount(0);
    await expect(page).not.toHaveURL(/#\/notes$/);
    // Shrinking into a phone-width Split View switches shells without a reload.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("navigation", { name: "Primary", exact: true })).toBeVisible();
    await expect(page.locator(".writeme-app-header")).toHaveCount(0);
});

test("the keyboard swaps the tab bar for formatting tools without dropping editor focus", async ({ page }) => {
    // A browser cannot open a software keyboard, so emulate what one does: shrink the visual viewport.
    await page.addInitScript(() => {
        const viewport = Object.assign(new EventTarget(), {
            height: window.innerHeight,
            offsetTop: 0,
            width: window.innerWidth,
            scale: 1,
        });
        Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
        Object.defineProperty(window, "__setKeyboard", {
            value: (height: number) => {
                viewport.height = window.innerHeight - height;
                viewport.dispatchEvent(new Event("resize"));
            },
        });
    });
    await page.goto("/");
    await importMarkdown(page, "Keyboard note", "Original text");
    const tabbar = page.getByRole("navigation", { name: "Primary", exact: true });
    const formatting = page.getByRole("toolbar", { name: "Formatting", exact: true });

    // The note is named in the header, and its tools fit one compact row without the desktop-only controls.
    await expect(page.locator(".writeme-phone-header").getByRole("heading", { name: "Keyboard note" })).toBeVisible();
    const noteTools = page.getByRole("toolbar", { name: "Note tools", exact: true });
    await expect(noteTools.getByText("Vim mode")).toHaveCount(0);
    expect((await noteTools.boundingBox())?.height).toBeLessThan(64);
    await expect(tabbar).toBeVisible();
    await expect(formatting).toHaveCount(0);

    const editor = page.locator(".ProseMirror").first();
    await editor.click();
    await editor.press("ControlOrMeta+a");
    await page.evaluate(() => (window as unknown as { __setKeyboard: (height: number) => void }).__setKeyboard(300));
    await expect(formatting).toBeVisible();
    await expect(tabbar).toHaveCount(0);
    for (const control of await formatting.getByRole("button").all()) {
        const bounds = await control.boundingBox();
        expect(bounds?.height).toBeGreaterThanOrEqual(44);
        expect(bounds?.width).toBeGreaterThanOrEqual(44);
    }

    await formatting.getByRole("button", { name: "Bold", exact: true }).click();
    await expect(editor.locator("strong")).toContainText("Original text");
    await expect(editor).toBeFocused();
    await expect(formatting.getByRole("button", { name: "Bold", exact: true })).toHaveAttribute("aria-pressed", "true");

    await page.evaluate(() => (window as unknown as { __setKeyboard: (height: number) => void }).__setKeyboard(0));
    await expect(tabbar).toBeVisible();
    await expect(formatting).toHaveCount(0);
});

/** What the phone does when another app shares to Writeme. */
async function share(page: Page, text: string, subject = ""): Promise<void> {
    await page.goto("/");
    await expect(page).toHaveURL(/#\/notes$/);
    const link = `writeme://share?text=${encodeURIComponent(text)}&subject=${encodeURIComponent(subject)}`;
    await page.evaluate((detail) => dispatchEvent(new CustomEvent("writeme:mobile-link", { detail })), link);
}

test("opens a note that starts with frontmatter and stays responsive", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Import Markdown file", { exact: true }).setInputFiles({
        name: "Metadata.md",
        mimeType: "text/markdown",
        buffer: Buffer.from("---\nstatus: inbox\n---\n\nText under the metadata."),
    });
    const editor = page.locator(".ProseMirror").first();
    await expect(editor).toContainText("Text under the metadata.");
    // A React mount read as typing used to add paragraphs without end.
    // Direct children only: the inputs of the properties form carry their own paragraphs.
    await expect.poll(() => editor.locator(":scope > p").count()).toBeLessThan(4);
    await expect(editor.getByLabel("status value")).toHaveValue("inbox");
    // The metadata itself still takes typing.
    await editor.getByRole("button", { name: "Source" }).click();
    const yaml = editor.locator("[data-node-view-content-react]").first();
    await yaml.click();
    await page.keyboard.insertText("ed");
    await expect(yaml).toContainText("status: inboxed");
    await expect(editor.getByText("Metadata (1 keys)")).toBeVisible();
});

test("a shared link asks for its title, tags and description before it is saved", async ({ page }) => {
    await page.route("https://article.test/**", (route) =>
        route.fulfill({
            contentType: "text/html",
            headers: { "access-control-allow-origin": "*" },
            body: `<html><head><title>Page title</title><meta name="description" content="Page summary"></head>
                <body><article><p>The body of the shared article.</p></article></body></html>`,
        }),
    );
    await share(page, "https://article.test/post", "Shared title");
    const dialog = page.getByRole("dialog", { name: "Read it later", exact: true });
    await expect(dialog.getByRole("textbox", { name: "Title" })).toHaveValue("Shared title");
    await expect(dialog.getByRole("textbox", { name: "Description" })).toHaveValue("Page summary");
    await dialog.getByRole("textbox", { name: "Title" }).fill("My reading");
    await dialog.getByRole("textbox", { name: "Description" }).fill("Read on the train");
    const tags = page.getByRole("combobox", { name: "Tags" });
    await tags.click();
    await tags.pressSequentially("travel");
    await page.getByRole("option", { name: "travel" }).click();
    // The picker stays open for more tags. Closing it must leave the dialog open.
    await tags.press("Escape");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Create Note", exact: true }).click();
    await expect(page).toHaveURL(/#\/note\//);
    await expect(page.locator(".ProseMirror").first()).toContainText("The body of the shared article.");
    await page.goto("/#/read-it-later");
    await page.reload();
    const saved = page.getByRole("article").filter({ hasText: "My reading" });
    await expect(saved).toContainText("Read on the train");
    await expect(dialog).toHaveCount(0);
    await page.goto("/#/notes");
    // The phone's note table shows how many tags a note has.
    const listed = page.getByRole("row").filter({ hasText: "My reading" });
    await expect(listed.getByRole("cell", { name: "Tags 1" })).toBeVisible();
});

test("a shared link to a page that cannot be read can still be saved", async ({ page }) => {
    await page.route("https://article.test/**", (route) => route.abort("internetdisconnected"));
    await share(page, "https://article.test/gone");
    const dialog = page.getByRole("dialog", { name: "Read it later", exact: true });
    await expect(dialog.getByRole("alert")).toContainText("You can still save the link");
    await expect(dialog.getByRole("textbox", { name: "Title" })).toHaveValue("article.test");
    await dialog.getByRole("button", { name: "Create Note", exact: true }).click();
    await expect(page.locator(".ProseMirror").first().getByRole("link")).toHaveAttribute(
        "href",
        "https://article.test/gone",
    );
});

test("sharing something without a link explains what to share", async ({ page }) => {
    await share(page, "just some words");
    await expect(page.getByText("Share a link to save it for later.")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Title" })).toHaveCount(0);
});

test("a tablet without a keyboard imports, finds, creates and exports a note, and reaches the settings", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 1366 });
    await page.goto("/");
    const status = page.getByRole("contentinfo", { name: "Status" });
    const runCommand = async (title: string): Promise<void> => {
        await status.getByRole("button", { name: "Commands", exact: true }).tap();
        const palette = page.getByRole("dialog", { name: "Command palette" });
        await palette.getByRole("combobox").fill(title);
        await palette.getByRole("option", { name: new RegExp(`^${title}`) }).first().tap();
    };

    const chooser = page.waitForEvent("filechooser");
    await runCommand("Import Markdown");
    await (await chooser).setFiles({
        name: "Tablet note.md",
        mimeType: "text/markdown",
        buffer: Buffer.from("Written on a tablet"),
    });
    await expect(page.locator(".ProseMirror").first()).toContainText("Written on a tablet");
    const imported = page.url();

    const download = page.waitForEvent("download");
    await runCommand("Export note");
    expect((await download).suggestedFilename()).toBe("Tablet note.md");

    await page.getByRole("main").getByRole("button", { name: /^New note/ }).first().tap();
    const dialog = page.getByRole("dialog", { name: /Create new note/i });
    await dialog.getByTitle("Note title").fill("Second tablet note");
    await dialog.getByRole("button", { name: /^Create/ }).tap();
    await expect(page).not.toHaveURL(imported);

    await status.getByRole("button", { name: "Notes", exact: true }).tap();
    const notes = page.getByRole("dialog", { name: "Find a note" });
    await notes.getByRole("combobox").fill("Tablet note");
    await notes.getByRole("option", { name: /^Tablet note/ }).first().tap();
    await expect(page).toHaveURL(imported);

    await page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: "Settings", exact: true }).tap();
    await expect(page).toHaveURL(/\/settings/);
});
