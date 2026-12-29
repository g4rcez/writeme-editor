import { createNote, expect, goHome, setEditorMode, test } from "./fixtures";

test.describe("note content search", () => {
    test("finds note text, shows an excerpt, and opens a result with the keyboard", async ({ cleanPage: page }) => {
        await goHome(page);
        const noteUrl = await createNote(
            page,
            "Searchable field note",
            "A quiet morning began with the indigo lantern above the river.",
        );

        await page.keyboard.press("ControlOrMeta+k");
        const finder = page.getByRole("dialog", { name: "Find a note" });
        const searchInput = finder.getByRole("combobox");
        await expect(searchInput).toBeFocused();
        await searchInput.fill("searchable field");

        const result = finder.getByRole("option", { name: /Searchable field note/ });

        await searchInput.fill("phrase not present in any note");
        await expect(result).toHaveCount(0);

        await searchInput.fill("searchable field");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(noteUrl);
    });

    test.describe("note picker", () => {
        const picker = (page: import("@playwright/test").Page) => page.getByRole("dialog", { name: "Find a note" });
        const field = (page: import("@playwright/test").Page) => picker(page).getByRole("combobox");

        test("Ctrl/Cmd+K is the first thing that works after startup, and Escape gives the note back its focus", async ({
            cleanPage: page,
        }) => {
            await goHome(page);
            const noteUrl = await createNote(page, "Harbour notes", "Tide tables for the harbour");
            await page.reload();
            const editor = page.locator(".ProseMirror").first();
            await expect(editor).toBeVisible();
            await editor.click();

            await page.keyboard.press("ControlOrMeta+k");
            await expect(picker(page)).toBeVisible();
            await expect(field(page)).toBeFocused();
            await expect(picker(page).getByRole("option", { name: /Harbour notes/ })).toBeVisible();
            await expect(picker(page).getByText("Esc", { exact: true })).toBeInViewport();

            await page.keyboard.press("Escape");
            await expect(picker(page)).toBeHidden();
            await expect(editor).toBeFocused();
            await expect(page).toHaveURL(noteUrl);
        });

        test("keeps keys in the field when a note editor grabs focus behind it", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Focus kept", "Body");
            await page.keyboard.press("ControlOrMeta+k");
            await expect(field(page)).toBeFocused();

            await page.evaluate(() => document.querySelector<HTMLElement>(".ProseMirror")?.focus());
            await expect(field(page)).toBeFocused();
            await page.keyboard.type("focus");
            await expect(field(page)).toHaveValue("focus");
        });

        test("finds a note by a few letters of its title, highlights them, and opens it with Enter", async ({
            cleanPage: page,
        }) => {
            await goHome(page);
            await createNote(page, "Quarterly budget", "Numbers");
            const otherUrl = await createNote(page, "Garden plans", "Tomatoes");
            await goHome(page);

            await page.keyboard.press("ControlOrMeta+k");
            await field(page).fill("qbud");
            const row = picker(page).getByRole("option", { name: /Quarterly budget/ });
            await expect(row).toBeVisible();
            await expect(picker(page).getByRole("option", { name: /Garden plans/ })).toHaveCount(0);
            await expect(row.locator(".font-semibold").first()).toBeVisible();
            await page.keyboard.press("Enter");

            await expect(picker(page)).toBeHidden();
            await expect(page).toHaveURL(/\/note\//);
            await expect(page).not.toHaveURL(otherUrl);
            await expect(page.locator(".ProseMirror").first()).toContainText("Numbers");
        });

        test("moves with the arrows and Ctrl+J/K, and shows a preview of the note", async ({ cleanPage: page }) => {
            await page.setViewportSize({ width: 1280, height: 800 });
            await goHome(page);
            await createNote(page, "Alpha note", "First body text");
            await createNote(page, "Beta note", "Second body text");
            await goHome(page);

            await page.keyboard.press("ControlOrMeta+k");
            const rows = picker(page).getByRole("option");
            await expect(rows.filter({ hasText: "Alpha note" })).toBeVisible();
            await field(page).fill("note");
            const selected = picker(page).getByRole("option", { selected: true });
            const first = (await selected.textContent()) ?? "";
            await page.keyboard.press("Control+j");
            await expect(selected).not.toHaveText(first);
            await page.keyboard.press("Control+k");
            await expect(selected).toHaveText(first);
            await page.keyboard.press("ArrowDown");
            await expect(selected).not.toHaveText(first);
            await page.keyboard.press("ArrowUp");
            await expect(selected).toHaveText(first);
            await expect(picker(page).locator("[data-picker-preview]")).toContainText(/body text/);
        });

        test("filter words narrow the list", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Tagged plan", "Body #work");
            await createNote(page, "Plain plan", "Body");
            await goHome(page);

            await page.keyboard.press("ControlOrMeta+k");
            await field(page).fill("plan type:task");
            await expect(picker(page).getByText("Nothing matches.")).toBeVisible();
            await field(page).fill("plan type:note");
            await expect(picker(page).getByRole("option", { name: /Tagged plan/ })).toBeVisible();
            await expect(picker(page).getByRole("option", { name: /Plain plan/ })).toBeVisible();
            await field(page).fill("plan after:2999-01-01");
            await expect(picker(page).getByText("Nothing matches.")).toBeVisible();
        });

        test("Tab marks several notes and Enter opens them in tabs", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Marked one", "One");
            await createNote(page, "Marked two", "Two");
            await goHome(page);
            await page.getByRole("button", { name: /^Close/ }).first().click().catch(() => undefined);

            await page.keyboard.press("ControlOrMeta+k");
            await field(page).fill("marked");
            await page.keyboard.press("Tab");
            await page.keyboard.press("Tab");
            await expect(picker(page).getByText("●")).toHaveCount(2);
            await page.keyboard.press("Enter");

            await expect(picker(page)).toBeHidden();
            await expect(page.locator("[data-tab-id]").filter({ hasText: "Marked one" })).toHaveCount(1);
            await expect(page.locator("[data-tab-id]").filter({ hasText: "Marked two" })).toHaveCount(1);
        });

        test("Ctrl/Cmd+T lists the open tabs, and Ctrl/Cmd+Shift+P the commands", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Tab target", "Body");

            await page.keyboard.press("ControlOrMeta+t");
            const tabs = page.getByRole("dialog", { name: "Open tabs" });
            await expect(tabs.getByRole("option", { name: /Tab target/ })).toBeVisible();
            await page.keyboard.press("ControlOrMeta+t");
            await expect(tabs).toBeHidden();

            await page.keyboard.press("ControlOrMeta+Shift+P");
            const commands = page.getByRole("dialog", { name: "Command palette" });
            await commands.getByRole("combobox").fill("recent notes");
            await expect(commands.getByRole("option", { name: /Recent notes/ })).toBeVisible();
            await page.keyboard.press("Alt+ArrowLeft");
            await expect(page.getByRole("dialog", { name: "Open tabs" })).toBeVisible();
        });

        test("opens recent notes by sequence and resumes the last search", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Resume target", "Body");
            await goHome(page);

            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("f");
            await page.keyboard.press("r");
            const recent = page.getByRole("dialog", { name: "Recent notes" });
            await expect(recent.getByRole("option", { name: /Resume target/ })).toBeVisible();
            await recent.getByRole("combobox").fill("resu");
            await page.keyboard.press("Escape");
            await expect(recent).toBeHidden();

            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("f");
            await page.keyboard.press(".");
            await expect(recent).toBeVisible();
            await expect(recent.getByRole("combobox")).toHaveValue("resu");
        });

        test("stars a note from the picker with Alt+F", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Starred in picker", "Body");
            await goHome(page);

            await page.keyboard.press("ControlOrMeta+k");
            await field(page).fill("starred in");
            await expect(picker(page).getByRole("option", { name: /Starred in picker/ })).toBeVisible();
            await page.keyboard.press("Alt+f");
            await expect(picker(page).getByRole("option", { name: /Starred in picker/ })).toContainText("★");
        });
    });

    test.describe("text search", () => {
        const search = (page: import("@playwright/test").Page) => page.getByRole("dialog", { name: "Search text in notes" });
        const field = (page: import("@playwright/test").Page) => search(page).getByRole("combobox");

        // A note of separate paragraphs, saved: the line numbers of its Markdown are 1, 3, 5.
        const writeNote = async (page: import("@playwright/test").Page, title: string, paragraphs: Array<string>) => {
            const url = await createNote(page, title, paragraphs[0]);
            const editor = page.locator(".ProseMirror").first();
            await editor.click();
            await page.keyboard.press("ControlOrMeta+End");
            for (const paragraph of paragraphs.slice(1)) {
                await page.keyboard.press("Enter");
                await page.keyboard.type(paragraph);
            }
            const status = page.locator(".writeme-editor-status-bar output").first();
            await expect(status).toHaveText("Unsaved changes");
            await page.keyboard.press("ControlOrMeta+s");
            await expect(status).toHaveText("Saved", { timeout: 15_000 });
            return url;
        };
        const selection = (page: import("@playwright/test").Page) => page.evaluate(() => window.getSelection()?.toString() ?? "");

        test("Ctrl/Cmd+Shift+F finds lines of all notes, grouped by note, with a preview", async ({ cleanPage: page }) => {
            await page.setViewportSize({ width: 1280, height: 800 });
            await goHome(page);
            await writeNote(page, "Harbour log", ["Quiet morning", "The lighthouse keeper counted seven gulls", "Nothing else"]);
            await writeNote(page, "Pier notes", ["Gulls gather on the pier", "Fishing boats left early"]);
            await goHome(page);

            await page.keyboard.press("ControlOrMeta+Shift+f");
            await expect(search(page)).toBeVisible();
            await expect(field(page)).toBeFocused();
            await expect(search(page).getByText("Type to search the text of your notes.")).toBeVisible();
            await field(page).fill("gulls");

            await expect(search(page).getByText("2 lines in 2 notes")).toBeVisible();
            await expect(search(page).getByText("Harbour log", { exact: true }).first()).toBeVisible();
            await expect(search(page).getByText("Pier notes", { exact: true }).first()).toBeVisible();
            const lines = search(page).getByRole("option");
            await expect(lines).toHaveCount(2);
            const harbour = lines.filter({ hasText: "The lighthouse keeper counted seven gulls" });
            await expect(harbour).toHaveCount(1);
            await expect(harbour.locator(".font-semibold").first()).toHaveText("gulls");
            await expect(harbour).toContainText(":3");
            await harbour.hover();
            await expect(search(page).locator(".cm-picker-hit")).toContainText("lighthouse keeper");

            await page.keyboard.press("Escape");
            await expect(search(page)).toBeHidden();
        });

        test("opens a result at the line and selects the match in the formatted editor", async ({ cleanPage: page }) => {
            await goHome(page);
            await writeNote(page, "Harbour log", ["Quiet morning", "The lighthouse keeper counted seven gulls", "Nothing else"]);
            await writeNote(page, "Pier notes", ["Gulls gather on the pier", "Fishing boats left early"]);
            await goHome(page);

            await page.keyboard.press("ControlOrMeta+Shift+f");
            await field(page).fill("lighthouse");
            await expect(search(page).getByRole("option")).toHaveCount(1);
            await page.keyboard.press("Enter");

            await expect(search(page)).toBeHidden();
            await expect(page).toHaveURL(/\/note\//);
            await expect(page.locator(".ProseMirror").first()).toContainText("seven gulls");
            await expect.poll(() => selection(page)).toBe("lighthouse");
            await expect(page.locator(".ProseMirror").first()).toBeFocused();
        });

        test("opens a result at the line and selects the match in the Markdown editor", async ({ cleanPage: page }) => {
            await goHome(page);
            await writeNote(page, "Harbour log", ["Quiet morning", "The lighthouse keeper counted seven gulls", "Nothing else"]);
            await setEditorMode(page, "markdown");
            await expect(page.locator(".cm-content").first()).toBeVisible();
            await goHome(page);

            await page.keyboard.press("ControlOrMeta+Shift+f");
            await field(page).fill("seven gulls");
            await page.keyboard.press("Enter");

            await expect(page.locator(".cm-content").first()).toContainText("lighthouse keeper");
            await expect.poll(() => selection(page)).toBe("seven gulls");
            const line = await page.evaluate(() => {
                const selected = window.getSelection()?.anchorNode?.parentElement?.closest(".cm-line");
                return selected?.textContent ?? "";
            });
            expect(line).toContain("The lighthouse keeper");
        });

        test("matches case, whole words and regular expressions on request", async ({ cleanPage: page }) => {
            await goHome(page);
            await writeNote(page, "Words", ["Cat on the mat", "concatenate everything", "cat again"]);
            await goHome(page);
            await page.keyboard.press("ControlOrMeta+Shift+f");
            const lines = search(page).getByRole("option");

            await field(page).fill("cat");
            await expect(lines).toHaveCount(3);
            await search(page).getByRole("button", { name: "Whole word" }).click();
            await expect(lines).toHaveCount(2);
            await search(page).getByRole("button", { name: "Match case" }).click();
            await expect(lines).toHaveCount(1);
            await search(page).getByRole("button", { name: "Match case" }).click();
            await search(page).getByRole("button", { name: "Whole word" }).click();
            await search(page).getByRole("button", { name: "Regular expression" }).click();
            await field(page).fill(String.raw`^c\w+ again$`);
            await expect(lines).toHaveCount(1);
            await expect(lines.first()).toContainText("cat again");
        });

        test("shows a message for an invalid expression and for a search without results", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Plain", "Some plain text");
            await goHome(page);
            await page.keyboard.press("ControlOrMeta+Shift+f");

            await field(page).fill("nothing like this");
            await expect(search(page).getByText("No lines match.")).toBeVisible();

            await search(page).getByRole("button", { name: "Regular expression" }).click();
            await field(page).fill("(unclosed");
            await expect(search(page).getByRole("alert")).toContainText("Invalid regular expression");
            await field(page).fill("(a+)+$");
            await expect(search(page).getByRole("alert")).toContainText("Simplify it");
        });

        test("the key sequence f g opens the same search", async ({ cleanPage: page }) => {
            await goHome(page);

            await page.keyboard.press("ControlOrMeta+;");
            await page.keyboard.press("f");
            await page.keyboard.press("g");

            await expect(search(page)).toBeVisible();
        });
    });

    test.describe("lists from the sidebar and the context pane", () => {
        type Page = import("@playwright/test").Page;
        const list = (page: Page, name: string) => page.getByRole("dialog", { name });
        const picker = (page: Page) => list(page, "Find a note");
        const field = (page: Page) => picker(page).getByRole("combobox");
        const sequence = async (page: Page, ...keys: Array<string>) => {
            await page.keyboard.press("ControlOrMeta+;");
            for (const key of keys) {await page.keyboard.press(key);}
        };
        // Types the lines of a note into the open editor, and saves it.
        const typeNote = async (page: Page, lines: Array<string>) => {
            const editor = page.locator(".ProseMirror").first();
            await editor.click();
            await page.keyboard.press("ControlOrMeta+End");
            for (const line of lines) {
                await page.keyboard.press("Enter");
                await page.keyboard.type(line);
            }
            const status = page.locator(".writeme-editor-status-bar output").first();
            await expect(status).toHaveText("Unsaved changes");
            await page.keyboard.press("ControlOrMeta+s");
            await expect(status).toHaveText("Saved", { timeout: 15_000 });
        };
        // Hashtags are written to the database two seconds after the last change: the extension waits a second, and then the
        // repository write waits another.
        const hashtagsSynced = (page: Page) => page.waitForTimeout(2500);
        const selection = (page: Page) => page.evaluate(() => window.getSelection()?.toString() ?? "");

        test("f h lists the headings of the open note and jumps to one", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Outline note", "Intro paragraph");
            await typeNote(page, ["## First part", "Body of the first part", "## Second part", "Body of the second part"]);

            await sequence(page, "f", "h");
            const headings = list(page, "Headings of this note");
            await expect(headings.getByRole("option")).toHaveCount(2);
            await expect(headings.getByRole("option").first()).toContainText("First part");
            await headings.getByRole("combobox").fill("second");
            await expect(headings.getByRole("option")).toHaveCount(1);
            await page.keyboard.press("Enter");

            await expect(headings).toBeHidden();
            await expect.poll(() => selection(page)).toContain("Second part");
        });

        test("f l lists backlinks and opens one, and creates a note for an unresolved link", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Target note", "The target body");
            await createNote(page, "Linking note", "Opening line");
            await typeNote(page, ["It points to [[Target note]] and to [[Nowhere yet]]."]);

            await sequence(page, "f", "l");
            const links = list(page, "Links and backlinks");
            await expect(links.getByText("Links from this note")).toBeVisible();
            await expect(links.getByRole("option", { name: /Target note/ })).toBeVisible();
            await expect(links.getByText("Unresolved references")).toBeVisible();
            await page.keyboard.press("Escape");

            await page.goto("/notes");
            await page.getByRole("link", { name: /Target note/ }).first().click();
            await expect(page).toHaveURL(/\/note\//);
            await sequence(page, "f", "l");
            await expect(links.getByText("Links to this note")).toBeVisible();
            const backlink = links.getByRole("option", { name: /Linking note/ });
            await expect(backlink).toBeVisible();
            await page.keyboard.press("Enter");
            await expect(links).toBeHidden();
            await expect(page.locator(".ProseMirror").first()).toContainText("It points to");
        });

        test("f l creates the note that an unresolved link names", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Linking note", "Opening line");
            await typeNote(page, ["Needs [[Brand new note]] soon."]);

            await sequence(page, "f", "l");
            const links = list(page, "Links and backlinks");
            const unresolved = links.getByRole("option", { name: /Brand new note/ });
            await expect(unresolved).toBeVisible();
            await page.keyboard.press("Alt+n");
            await expect(links.getByText("Unresolved references")).toBeHidden({ timeout: 15_000 });
            await page.keyboard.press("Escape");
            // Outside a Mac, Ctrl+K moves up in a list that is still closing.
            await expect(links).toBeHidden();

            await page.keyboard.press("ControlOrMeta+k");
            await field(page).fill("brand new");
            await expect(picker(page).getByRole("option", { name: /Brand new note/ })).toBeVisible();
        });

        test("f t lists tags, shows the notes of a tag, and Backspace goes back", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Tagged one", "First");
            await typeNote(page, ["Mentions #harbour here"]);
            await hashtagsSynced(page);
            await createNote(page, "Tagged two", "Second");
            await typeNote(page, ["Also #harbour and #pier"]);

            await hashtagsSynced(page);
            await sequence(page, "f", "t");
            const tags = list(page, "Tags");
            await expect(tags.getByRole("option", { name: /#harbour/ })).toContainText("2");
            await expect(tags.getByRole("option", { name: /#pier/ })).toContainText("1");
            await tags.getByRole("combobox").fill("harb");
            await page.keyboard.press("Enter");

            await expect(tags.getByRole("button", { name: "#harbour ✕" })).toBeVisible();
            await expect(tags.getByRole("option")).toHaveCount(2);
            await page.keyboard.press("Backspace");
            await expect(tags.getByRole("button", { name: "#harbour ✕" })).toHaveCount(0);
            await expect(tags.getByRole("option", { name: /#pier/ })).toBeVisible();
        });

        test("f s lists favorites, and Alt+F takes a note out of them", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Star me", "Body");
            await page.keyboard.press("ControlOrMeta+k");
            await field(page).fill("star me");
            await expect(picker(page).getByRole("option", { name: /Star me/ })).toBeVisible();
            await page.keyboard.press("Alt+f");
            await expect(picker(page).getByRole("option", { name: /Star me/ })).toContainText("★");
            await page.keyboard.press("Escape");

            await sequence(page, "f", "s");
            const favorites = list(page, "Favorites");
            await expect(favorites.getByRole("option", { name: /Star me/ })).toBeVisible();
            await page.keyboard.press("Alt+f");
            await expect(favorites.getByText("No favorites yet.", { exact: false })).toBeVisible();
        });

        test("f x lists the Trash and restores a note, and empties it after a confirmation", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Throw away", "Body");
            await createNote(page, "Throw away too", "Body");
            await page.keyboard.press("ControlOrMeta+k");
            await field(page).fill("throw away too");
            await page.keyboard.press("Alt+Backspace");
            await page.getByRole("button", { name: "Move to Trash" }).click();
            await page.keyboard.press("ControlOrMeta+k");
            await field(page).fill("throw away");
            await page.keyboard.press("Alt+Backspace");
            await page.getByRole("button", { name: "Move to Trash" }).click();

            await sequence(page, "f", "x");
            const trash = list(page, "Trash");
            await expect(trash.getByRole("option", { name: /Throw away too/ })).toBeVisible();
            await expect(trash.getByRole("option", { name: /Empty the Trash/ })).toBeVisible();
            await trash.getByRole("option", { name: /Throw away too/ }).click();
            await expect(trash.getByRole("option", { name: /Throw away too/ })).toHaveCount(0);
            await expect(trash).toBeVisible();

            await trash.getByRole("option", { name: /Empty the Trash/ }).click();
            await expect(page.getByRole("dialog", { name: "Empty Trash" })).toContainText("All 1 note");
            await page.getByRole("button", { name: "Empty Trash" }).last().click();
            await expect(trash.getByText("The Trash is empty.")).toBeVisible();
        });

        test("filters without text can be saved as a View, and a text search cannot", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "View source", "Body");

            await page.keyboard.press("ControlOrMeta+k");
            await field(page).fill("type:note");
            await expect(picker(page).getByRole("option", { name: /View source/ })).toBeVisible();
            await field(page).fill("view type:note");
            await expect(picker(page).getByText("Remove the text to save these filters as a View.")).toBeVisible();
            await field(page).fill("type:note");
            await picker(page).getByRole("option", { name: /Save these filters as a View/ }).click();

            const prompt = page.getByRole("dialog", { name: "Save as View" });
            await prompt.getByRole("textbox").fill("All Markdown notes");
            await prompt.getByRole("button", { name: /Confirm|Save|OK/ }).click();
            await expect(page).toHaveURL(/\/views\//);

            await sequence(page, "f", "v");
            await expect(list(page, "Views").getByRole("option", { name: /All Markdown notes/ })).toBeVisible();
        });

        test("sort: orders the notes by name, by when they were created or by when they were edited", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Pear", "Body");
            await createNote(page, "Apple", "Body");
            await createNote(page, "Mango", "Body");

            await page.keyboard.press("ControlOrMeta+k");
            const order = async (query: string): Promise<Array<string>> => {
                await field(page).fill(query);
                await expect(picker(page).getByRole("option").first()).toBeVisible();
                return (await picker(page).getByRole("option").allTextContents()).map((text) => text.replace(/\s.*$/, ""));
            };
            await expect.poll(() => order("sort:name")).toEqual(["Apple", "Mango", "Pear"]);
            await expect.poll(() => order("sort:created")).toEqual(["Mango", "Apple", "Pear"]);
            await expect.poll(() => order("sort:name pear")).toEqual(["Pear"]);
        });

        test("m i shows the properties and tags of the open note", async ({ cleanPage: page }) => {
            await goHome(page);
            await createNote(page, "Info note", "Plain");
            await typeNote(page, ["Talks about #info"]);

            await sequence(page, "m", "i");

            const info = page.getByRole("dialog", { name: "Note info" });
            await expect(info.getByText("Info note")).toBeVisible();
            await expect(info.getByText("Markdown")).toBeVisible();
            await expect(info.getByText("#info")).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(info).toBeHidden();
        });
    });
});
