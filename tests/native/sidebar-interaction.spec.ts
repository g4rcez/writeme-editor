import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type {} from "../../packages/editor/src/preload";

async function launch(directory: string): Promise<ElectronApplication> {
    const bootstrap = path.join(directory, "bootstrap.cjs");
    const resources = process.platform === "darwin" ? "writeme.app/Contents/Resources" : "resources";
    const entry =
        process.env.CONTEXT_NATIVE_ENTRY ??
        `out/writeme-${process.platform}-${process.arch}/${resources}/app.asar/.vite/build/main.js`;
    await writeFile(
        bootstrap,
        `const { app } = require("electron");\napp.setPath("appData", ${JSON.stringify(directory)});\napp.setPath("userData", ${JSON.stringify(directory)});\nrequire(${JSON.stringify(path.resolve(entry))});\n`,
    );
    return electron.launch({
        args: [bootstrap, "--no-sandbox", "--workspace-instance"],
        env: { ...process.env, NODE_ENV: "production" },
        timeout: 30_000,
    });
}

const openWorkspace = async (application: ElectronApplication, page: Page, folder: string): Promise<void> => {
    await application.evaluate(({ dialog }, chosen) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] });
    }, folder);
    await page.getByRole("contentinfo", { name: "Status" }).getByRole("button", { name: "Commands", exact: true }).click();
    const commands = page.getByRole("dialog", { name: "Command palette" });
    await commands.getByRole("combobox").fill("Open a recent workspace");
    await commands.getByRole("option", { name: /^Open a recent workspace/ }).first().click();
    const workspaces = page.getByRole("dialog", { name: "Workspaces" });
    await expect(workspaces).toBeVisible();
    await workspaces.getByRole("option", { name: "Open a folder…" }).click();
    await expect(page.getByLabel("Current workspace")).toContainText(path.basename(folder), { timeout: 30_000 });
};

test("the sidebar answers to the mouse and to the arrow keys in the packaged app", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "writeme-sidebar-native-"));
    const notes = await mkdir(path.join(directory, "notes"), { recursive: true }).then(() => realpath(path.join(directory, "notes")));
    await writeFile(path.join(notes, "alpha.md"), "# Alpha\n");
    await writeFile(path.join(notes, "beta.md"), "# Beta\n");
    await writeFile(path.join(notes, "gamma.md"), "# Gamma\n");
    let application: ElectronApplication | undefined;
    try {
        application = await launch(directory);
        const page = await application.firstWindow();
        await application.evaluate(({ BrowserWindow }) => {
            const window = BrowserWindow.getAllWindows()[0];
            window?.setMinimumSize(1100, 700);
            window?.setContentSize(1280, 800);
        });
        await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeGreaterThanOrEqual(1024);
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({
            timeout: 30_000,
        });
        await openWorkspace(application, page, notes);

        const explorer = page.getByRole("complementary", { name: "Explorer" });
        const tree = explorer.getByRole("tree");
        await expect(tree.getByRole("treeitem")).toHaveCount(3, { timeout: 30_000 });

        const second = tree.getByRole("treeitem", { name: /beta/ });
        await tree.getByRole("treeitem").first().focus();
        await page.keyboard.press("ArrowDown");
        await expect(second).toBeFocused();
        await expect(second).toHaveAttribute("aria-selected", "true");
        await page.keyboard.press("ArrowDown");
        await expect(tree.getByRole("treeitem", { name: /gamma/ })).toBeFocused();
        await page.keyboard.press("ArrowUp");
        await expect(second).toBeFocused();

        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/note\//);

        await tree.getByRole("treeitem", { name: /gamma/ }).click();
        await expect(tree.getByRole("treeitem", { name: /gamma/ })).toHaveAttribute("aria-selected", "true");

        const rail = page.getByRole("navigation", { name: "Workspace" });
        await rail.getByRole("button", { name: "Settings" }).click();
        await expect(page).toHaveURL(/settings/);
    } finally {
        await application?.close();
        await rm(directory, { recursive: true, force: true });
    }
});

test("files are filtered, renamed and moved to a folder from the keyboard", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "writeme-tree-keys-native-"));
    const notes = await mkdir(path.join(directory, "notes/docs"), { recursive: true }).then(() => realpath(path.join(directory, "notes")));
    await writeFile(path.join(notes, "alpha.md"), "# Alpha\n");
    await writeFile(path.join(notes, "beta.md"), "# Beta\n");
    let application: ElectronApplication | undefined;
    try {
        application = await launch(directory);
        const page = await application.firstWindow();
        await application.evaluate(({ BrowserWindow }) => {
            BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800);
        });
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({
            timeout: 30_000,
        });
        await openWorkspace(application, page, notes);
        const tree = page.getByRole("complementary", { name: "Explorer" }).getByRole("tree");
        const docs = tree.getByRole("treeitem", { name: /docs/ });
        const alpha = tree.getByRole("treeitem", { name: /alpha/ });
        const beta = tree.getByRole("treeitem", { name: /beta/ });
        const renamed = tree.getByRole("treeitem", { name: /renamed/ });
        await expect(tree.getByRole("treeitem")).toHaveCount(3, { timeout: 30_000 });

        await tree.getByRole("treeitem").first().focus();
        await page.keyboard.type("beta");
        const filter = page.getByPlaceholder("Filter files…");
        await expect(filter).toHaveValue("beta");
        await expect(alpha).toHaveCount(0);
        await expect(beta).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(filter).toHaveValue("");
        await expect(alpha).toBeVisible();

        await page.keyboard.press("ArrowDown");
        await expect(tree.getByRole("treeitem").first()).toBeFocused();
        await page.keyboard.press("Home");
        await page.keyboard.press("ArrowDown");
        await expect(alpha).toBeFocused();
        await page.keyboard.press("F2");
        await page.getByPlaceholder("New name").fill("renamed.md");
        await page.keyboard.press("Enter");
        await expect(renamed).toBeFocused();
        await expect.poll(() => readdir(notes)).toEqual(expect.arrayContaining(["beta.md", "docs", "renamed.md"]));

        await page.keyboard.press("ControlOrMeta+x");
        await page.keyboard.press("Home");
        await expect(docs).toBeFocused();
        await page.keyboard.press("ControlOrMeta+v");
        await expect.poll(() => readdir(path.join(notes, "docs"))).toEqual(["renamed.md"]);
        await expect(renamed).toBeFocused();
        expect(await readFile(path.join(notes, "docs/renamed.md"), "utf8")).toBe("# Alpha\n");

        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/note\//);
        await expect(page.locator(".ProseMirror")).toBeVisible();
        await renamed.focus();
        await page.keyboard.press("Escape");
        await expect(page.locator(".ProseMirror")).toBeFocused();
    } finally {
        await application?.close();
        await rm(directory, { recursive: true, force: true });
    }
});

test("the sidebar drawer of a half-width window opens, takes the arrow keys and clicks", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "writeme-drawer-native-"));
    const notes = await mkdir(path.join(directory, "notes"), { recursive: true }).then(() => realpath(path.join(directory, "notes")));
    await writeFile(path.join(notes, "alpha.md"), "# Alpha\n");
    await writeFile(path.join(notes, "beta.md"), "# Beta\n");
    let application: ElectronApplication | undefined;
    try {
        application = await launch(directory);
        const page = await application.firstWindow();
        await application.evaluate(({ BrowserWindow }) => {
            BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800);
        });
        await expect(page.getByRole("heading", { name: "Your notes, ready when you are." })).toBeVisible({
            timeout: 30_000,
        });
        await openWorkspace(application, page, notes);
        await application.evaluate(({ BrowserWindow }) => {
            BrowserWindow.getAllWindows()[0]?.setContentSize(700, 800);
        });
        await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThan(768);

        const status = page.getByRole("contentinfo", { name: "Status" });
        await status.getByRole("button", { name: "Explorer", exact: true }).click();
        const tree = page.getByRole("complementary", { name: "Explorer" }).getByRole("tree");
        await expect(tree.getByRole("treeitem")).toHaveCount(2, { timeout: 30_000 });
        await expect(tree.getByRole("treeitem", { name: /alpha/ })).toBeFocused();

        await page.keyboard.press("ArrowDown");
        await expect(tree.getByRole("treeitem", { name: /beta/ })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/note\//);

        await page.getByRole("button", { name: "Close the explorer" }).click();
        await expect(page.getByRole("complementary", { name: "Explorer" })).toBeHidden();
        await status.getByRole("button", { name: "Explorer", exact: true }).click();
        await expect(tree.getByRole("treeitem", { name: /beta/ })).toBeVisible();
        await tree.getByRole("treeitem", { name: /alpha/ }).click();
        await expect(page).toHaveURL(/note\//);
        await expect(page.getByRole("textbox", { name: "Note title" })).toHaveValue(/alpha/i);
    } finally {
        await application?.close();
        await rm(directory, { recursive: true, force: true });
    }
});
