import fs from "node:fs/promises";
import path from "node:path";

/** Forge's platform and architecture names, as its hooks receive them. */
export type PruneTarget = { platform: string; arch: string };

const exists = (file: string): Promise<boolean> =>
    fs.access(file).then(
        () => true,
        () => false,
    );

const remove = (file: string): Promise<void> => fs.rm(file, { recursive: true, force: true });

function targetNames({ platform, arch }: PruneTarget): Array<string> {
    const os = platform === "mas" ? "darwin" : platform;
    const architectures = arch === "universal" ? ["x64", "arm64"] : [arch];
    return architectures.map((architecture) => `${os}-${architecture}`);
}

async function removeEntriesExcept(directory: string, keep: (name: string) => boolean): Promise<void> {
    const names = await fs.readdir(directory).catch(() => []);
    await Promise.all(names.filter((name) => !keep(name)).map((name) => remove(path.join(directory, name))));
}

/** better-sqlite3 ships a prebuilt binary per platform, plus the SQLite sources to compile one. */
async function pruneSqlite(module: string, targets: Array<string>): Promise<void> {
    if (!(await exists(module))) {return;}
    const prebuilds = path.join(module, "prebuilds");
    const binaries = targets.map((target) => `${target}.node`);
    const hasPrebuilds = (await Promise.all(binaries.map((name) => exists(path.join(prebuilds, name))))).every(Boolean);

    if (hasPrebuilds) {
        await removeEntriesExcept(prebuilds, (name) => binaries.includes(name));
        await remove(path.join(module, "build"));
    } else if (await exists(path.join(module, "build/Release/better_sqlite3.node"))) {
        await remove(prebuilds);
    } else {
        throw new Error(`No better-sqlite3 binary for ${targets.join(", ")} in ${module}`);
    }
    await Promise.all([remove(path.join(module, "deps")), remove(path.join(module, "src"))]);
}

/** node-pty loads build/Release first, so its prebuilds are only needed when nothing was compiled. */
async function prunePty(module: string, targets: Array<string>): Promise<void> {
    if (!(await exists(module))) {return;}
    const prebuilds = path.join(module, "prebuilds");
    const compiled = targets[0]?.startsWith("win32") ? "build/Release/conpty.node" : "build/Release/pty.node";

    if (await exists(path.join(module, compiled))) {
        await remove(prebuilds);
        return;
    }
    if (!(await Promise.all(targets.map((target) => exists(path.join(prebuilds, target))))).every(Boolean)) {
        throw new Error(`No node-pty binary for ${targets.join(", ")} in ${module}`);
    }
    await removeEntriesExcept(prebuilds, (name) => targets.includes(name));
    const files = await fs.readdir(prebuilds, { recursive: true });
    await Promise.all(files.filter((file) => file.endsWith(".pdb")).map((file) => remove(path.join(prebuilds, file))));
}

/** Removes from the packaged native modules the binaries and sources that cannot run on the target. */
export async function pruneNativeModules(buildPath: string, target: PruneTarget): Promise<void> {
    const targets = targetNames(target);
    await pruneSqlite(path.join(buildPath, "node_modules/better-sqlite3"), targets);
    await prunePty(path.join(buildPath, "node_modules/node-pty"), targets);
}
