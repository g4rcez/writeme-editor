// @vitest-environment node
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pruneElectronLocales } from "./prune-locales.ts";
import { pruneNativeModules } from "./prune-native-modules.ts";

let root: string;
beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "writeme-prune-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

async function createFiles(files: Array<string>): Promise<void> {
    for (const file of files) {
        await mkdir(path.dirname(path.join(root, file)), { recursive: true });
        await writeFile(path.join(root, file), "x");
    }
}

async function listFiles(): Promise<Array<string>> {
    const entries = await readdir(root, { recursive: true, withFileTypes: true });
    return entries
        .filter((entry) => entry.isFile())
        .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
        .toSorted();
}

describe("pruneNativeModules", () => {
    const sqlite = "node_modules/better-sqlite3";
    const pty = "node_modules/node-pty";

    it("keeps only what the target can load", async () => {
        await createFiles([
            `${sqlite}/lib/index.js`,
            `${sqlite}/prebuilds/darwin-arm64.node`,
            `${sqlite}/prebuilds/darwin-x64.node`,
            `${sqlite}/prebuilds/linux-x64.node`,
            `${sqlite}/deps/sqlite3/sqlite3.c`,
            `${sqlite}/src/addon.cpp`,
            `${sqlite}/build/config.gypi`,
            `${pty}/build/Release/pty.node`,
            `${pty}/prebuilds/darwin-arm64/pty.node`,
            `${pty}/prebuilds/win32-x64/pty.pdb`,
            `${pty}/lib/index.js`,
        ]);

        await pruneNativeModules(root, { platform: "mas", arch: "arm64" });

        expect(await listFiles()).toEqual([
            `${sqlite}/lib/index.js`,
            `${sqlite}/prebuilds/darwin-arm64.node`,
            `${pty}/build/Release/pty.node`,
            `${pty}/lib/index.js`,
        ]);
    });

    it("keeps the target's node-pty prebuild, without debug files, when nothing was compiled", async () => {
        await createFiles([
            `${pty}/prebuilds/win32-x64/pty.node`,
            `${pty}/prebuilds/win32-x64/pty.pdb`,
            `${pty}/prebuilds/win32-arm64/pty.node`,
        ]);

        await pruneNativeModules(root, { platform: "win32", arch: "x64" });

        expect(await listFiles()).toEqual([`${pty}/prebuilds/win32-x64/pty.node`]);
    });

    it("fails the packaging instead of shipping without a database binary", async () => {
        await createFiles([`${sqlite}/prebuilds/darwin-arm64.node`]);

        await expect(pruneNativeModules(root, { platform: "linux", arch: "x64" })).rejects.toThrow(
            "No better-sqlite3 binary for linux-x64",
        );
    });
});

describe("pruneElectronLocales", () => {
    it("keeps the English locales of a macOS and of a Windows or Linux distribution", async () => {
        const framework = "Electron.app/Contents/Frameworks/Electron Framework.framework/Versions/A/Resources";
        await createFiles([
            `${framework}/en.lproj/locale.pak`,
            `${framework}/en_GB_NEUTER.lproj/locale.pak`,
            `${framework}/pt_BR.lproj/locale.pak`,
            `${framework}/resources.pak`,
            "Electron.app/Contents/Resources/en_GB.lproj/a",
            "Electron.app/Contents/Resources/fr.lproj/a",
            "Electron.app/Contents/Resources/electron.icns",
            "locales/en-US.pak",
            "locales/de.pak",
        ]);

        await pruneElectronLocales(root);

        expect(await listFiles()).toEqual([
            `${framework}/en.lproj/locale.pak`,
            `${framework}/en_GB_NEUTER.lproj/locale.pak`,
            `${framework}/resources.pak`,
            "Electron.app/Contents/Resources/electron.icns",
            "Electron.app/Contents/Resources/en_GB.lproj/a",
            "locales/en-US.pak",
        ].toSorted());
    });
});
