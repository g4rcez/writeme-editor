import { createHash } from "node:crypto";
import { chmod, lstat, mkdir, readFile, readlink, rename, rm, symlink, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const RELEASE_BY_TAG = "https://api.github.com/repos/g4rcez/writeme-editor/releases/tags/";

/** The standalone binaries that the releases publish. */
const RELEASE_ASSETS: Record<string, string> = {
    "darwin-arm64": "writeme-darwin-arm64",
    "linux-x64": "writeme-linux-x64",
    "win32-x64": "writeme-windows-x64.exe",
};

/** Where older versions of the app kept the CLI that they linked to. */
const BUNDLED_CLI = /app\.asar\.unpacked[/\\]packages[/\\]cli[/\\]dist/;

export type CliInstallResult = {
    installPath: string;
    sourcePath: string;
    mode: "cmd" | "symlink";
};

export type InstallCliOptions = {
    /** Folder that the app owns, where the downloaded binary is kept. */
    directory: string;
    version: string;
    platform?: NodeJS.Platform;
    arch?: string;
    env?: NodeJS.ProcessEnv;
    homeDir?: string;
    installPath?: string;
    fetch?: (url: string, init?: RequestInit) => Promise<Response>;
    /** Platform check of the downloaded file, such as its code signature. It must throw to reject the file. */
    verify?: (file: string) => Promise<void>;
};

type ReleaseAsset = { name: string; browser_download_url: string; digest?: string | null };

export function defaultCliInstallPath({
    platform = process.platform,
    env = process.env,
    homeDir = os.homedir(),
}: Pick<InstallCliOptions, "platform" | "env" | "homeDir"> = {}): string {
    if (platform === "win32") {
        return path.join(
            env.LOCALAPPDATA ?? path.join(homeDir, "AppData", "Local"),
            "Microsoft",
            "WindowsApps",
            "writeme.cmd",
        );
    }
    return path.join(homeDir, ".local", "bin", "writeme");
}

export function downloadedCliPath(directory: string, platform: NodeJS.Platform = process.platform): string {
    return path.join(directory, platform === "win32" ? "writeme.exe" : "writeme");
}

const versionFile = (directory: string): string => path.join(directory, "version");

const readOptional = (file: string): Promise<string | null> => readFile(file, "utf8").catch(() => null);

async function isDownloaded(directory: string, version: string, platform: NodeJS.Platform): Promise<boolean> {
    if ((await readOptional(versionFile(directory))) !== version) {return false;}
    return lstat(downloadedCliPath(directory, platform)).then(
        (stat) => stat.isFile(),
        () => false,
    );
}

async function fetchOk(request: NonNullable<InstallCliOptions["fetch"]>, url: string, headers: Record<string, string>) {
    const response = await request(url, { headers: { "User-Agent": "writeme", ...headers } });
    if (!response.ok) {throw new Error(`Could not download the CLI: ${url} answered ${response.status}.`);}
    return response;
}

async function downloadCli(options: InstallCliOptions, platform: NodeJS.Platform): Promise<void> {
    const { directory, version, arch = process.arch, fetch: request = globalThis.fetch, verify } = options;
    const assetName = RELEASE_ASSETS[`${platform}-${arch}`];
    if (!assetName) {
        throw new Error(`No CLI is published for ${platform}-${arch}. Install it with npm: @writeme.dev/cli`);
    }
    const release = (await (
        await fetchOk(request, `${RELEASE_BY_TAG}v${version}`, { Accept: "application/vnd.github+json" })
    ).json()) as { assets?: Array<ReleaseAsset> };
    const asset = release.assets?.find((candidate) => candidate.name === assetName);
    if (!asset) {throw new Error(`Release v${version} has no ${assetName} yet. Try again later.`);}
    const expected = asset.digest?.match(/^sha256:([0-9a-f]{64})$/)?.[1];
    if (!expected) {throw new Error(`Release v${version} publishes no checksum for ${assetName}.`);}

    const binary = Buffer.from(await (await fetchOk(request, asset.browser_download_url, {})).arrayBuffer());
    if (createHash("sha256").update(binary).digest("hex") !== expected) {
        throw new Error("The downloaded CLI does not match its checksum. Nothing was installed.");
    }

    await mkdir(directory, { recursive: true });
    const partial = path.join(directory, platform === "win32" ? "download.exe" : "download");
    try {
        await writeFile(partial, binary);
        await chmod(partial, 0o755);
        await verify?.(partial);
        // A rename replaces the file even while an older CLI is running.
        await rename(partial, downloadedCliPath(directory, platform));
        await writeFile(versionFile(directory), version, "utf8");
    } finally {
        await rm(partial, { force: true });
    }
}

async function assertReplaceable(installPath: string): Promise<void> {
    const stat = await lstat(installPath).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") {return null;}
        throw error;
    });
    if (stat && !stat.isSymbolicLink()) {
        throw new Error(`Refusing to overwrite non-symlink file at ${installPath}. Remove it and try again.`);
    }
}

const pendingDownloads = new Map<string, Promise<void>>();

function downloadOnce(options: InstallCliOptions, platform: NodeJS.Platform): Promise<void> {
    const pending = pendingDownloads.get(options.directory);
    if (pending) {return pending;}
    const download = downloadCli(options, platform).finally(() => pendingDownloads.delete(options.directory));
    pendingDownloads.set(options.directory, download);
    return download;
}

/** Downloads the CLI of this version, unless it is already here, and puts it on the user's PATH. */
export async function installCli(options: InstallCliOptions): Promise<CliInstallResult> {
    const platform = options.platform ?? process.platform;
    const sourcePath = downloadedCliPath(options.directory, platform);
    const installPath =
        options.installPath ??
        defaultCliInstallPath({ platform, env: options.env, homeDir: options.homeDir });

    // Fails before the download when the user's own file is in the way.
    if (platform !== "win32") {await assertReplaceable(installPath);}
    if (!(await isDownloaded(options.directory, options.version, platform))) {
        await downloadOnce(options, platform);
    }
    await mkdir(path.dirname(installPath), { recursive: true });

    if (platform === "win32") {
        await writeFile(installPath, `@echo off\r\n"${sourcePath}" %*\r\n`, "utf8");
        return { installPath, sourcePath, mode: "cmd" };
    }

    await assertReplaceable(installPath);
    await unlink(installPath).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") {throw error;}
    });
    await symlink(sourcePath, installPath);
    return { installPath, sourcePath, mode: "symlink" };
}

/**
 * Keeps a CLI that the user installed from the app on the app's version. An app update removes the CLI that older
 * versions linked to, and `writeme` would stop working without this. Returns null when there is nothing to do.
 */
export async function refreshInstalledCli(options: InstallCliOptions): Promise<CliInstallResult | null> {
    const platform = options.platform ?? process.platform;
    const installPath =
        options.installPath ??
        defaultCliInstallPath({ platform, env: options.env, homeDir: options.homeDir });
    const target =
        platform === "win32" ? await readOptional(installPath) : await readlink(installPath).catch(() => null);
    if (target === null) {return null;}
    const managed = downloadedCliPath(options.directory, platform);
    if (!target.includes(managed) && !BUNDLED_CLI.test(target)) {return null;}
    if (target.includes(managed) && (await isDownloaded(options.directory, options.version, platform))) {return null;}
    return installCli({ ...options, installPath });
}
