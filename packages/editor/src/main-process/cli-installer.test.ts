// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readlink, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultCliInstallPath, installCli, refreshInstalledCli } from "./cli-installer";

const binary = "#!/bin/sh\necho writeme\n";
const sha256 = createHash("sha256").update(binary).digest("hex");

let dir: string;
let directory: string;
let installPath: string;

beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "writeme-cli-install-"));
    directory = path.join(dir, "userData", "cli");
    installPath = path.join(dir, "bin", "writeme");
});
afterEach(() => rm(dir, { recursive: true, force: true }));

function release(digest: string | null = `sha256:${sha256}`) {
    return vi.fn(async (url: string) =>
        url.includes("/releases/tags/")
            ? Response.json({
                  assets: [
                      { name: "writeme-darwin-arm64", browser_download_url: "https://example.test/cli", digest },
                  ],
              })
            : new Response(binary),
    );
}

const options = (fetch: ReturnType<typeof release>, version = "2.0.0") => ({
    directory,
    version,
    installPath,
    platform: "darwin" as const,
    arch: "arm64",
    fetch,
});

describe("cli-installer", () => {
    it("uses a per-user install path on POSIX", () => {
        expect(defaultCliInstallPath({ platform: "darwin", homeDir: "/Users/me" })).toBe(
            path.join("/Users/me", ".local", "bin", "writeme"),
        );
    });

    it("downloads the CLI of the app's version and links it", async () => {
        const fetch = release();
        const verify = vi.fn(async () => undefined);

        const result = await installCli({ ...options(fetch), verify });

        expect(result).toStrictEqual({ installPath, sourcePath: path.join(directory, "writeme"), mode: "symlink" });
        expect(String(fetch.mock.calls[0]![0])).toMatch(/\/releases\/tags\/v2\.0\.0$/);
        await expect(readFile(installPath, "utf8")).resolves.toBe(binary);
        expect(verify).toHaveBeenCalledOnce();
    });

    it("does not download a version that is already there", async () => {
        await installCli(options(release()));
        const fetch = release();

        await installCli(options(fetch));

        expect(fetch).not.toHaveBeenCalled();
    });

    it.each([
        ["a wrong checksum", `sha256:${"0".repeat(64)}`, "does not match its checksum"],
        ["no checksum", null, "publishes no checksum"],
    ])("installs nothing with %s", async (_name, digest, message) => {
        await expect(installCli(options(release(digest)))).rejects.toThrow(message);
        await expect(readFile(path.join(directory, "writeme"))).rejects.toThrow("ENOENT");
        await expect(readlink(installPath)).rejects.toThrow("ENOENT");
    });

    it("installs nothing when the platform check rejects the file", async () => {
        const verify = async () => {
            throw new Error("bad signature");
        };

        await expect(installCli({ ...options(release()), verify })).rejects.toThrow("bad signature");
        await expect(readFile(path.join(directory, "writeme"))).rejects.toThrow("ENOENT");
    });

    it("refuses to overwrite a non-symlink target, before downloading", async () => {
        await mkdir(path.dirname(installPath), { recursive: true });
        await writeFile(installPath, "existing", "utf8");
        const fetch = release();

        await expect(installCli(options(fetch))).rejects.toThrow(/Refusing to overwrite/);
        expect(fetch).not.toHaveBeenCalled();
    });

    it("writes a Windows command shim", async () => {
        const fetch = vi.fn(async (url: string) =>
            url.includes("/releases/tags/")
                ? Response.json({
                      assets: [
                          {
                              name: "writeme-windows-x64.exe",
                              browser_download_url: "https://example.test/cli",
                              digest: `sha256:${sha256}`,
                          },
                      ],
                  })
                : new Response(binary),
        );

        await installCli({ ...options(fetch), platform: "win32", arch: "x64" });

        await expect(readFile(installPath, "utf8")).resolves.toContain(`"${path.join(directory, "writeme.exe")}" %*`);
    });

    it("moves a link to the CLI that older apps bundled to a downloaded one", async () => {
        await mkdir(path.dirname(installPath), { recursive: true });
        await symlink("/Applications/writeme.app/Contents/Resources/app.asar.unpacked/packages/cli/dist/writeme", installPath);

        await refreshInstalledCli(options(release()));

        await expect(readlink(installPath)).resolves.toBe(path.join(directory, "writeme"));
    });

    it("updates an installed CLI after the app version changes", async () => {
        await installCli(options(release()));
        const fetch = release();

        await refreshInstalledCli(options(fetch, "2.1.0"));

        expect(String(fetch.mock.calls[0]![0])).toMatch(/v2\.1\.0$/);
    });

    it("leaves alone a CLI that the user installed some other way, or never installed", async () => {
        const fetch = release();

        await expect(refreshInstalledCli(options(fetch))).resolves.toBeNull();
        await mkdir(path.dirname(installPath), { recursive: true });
        await symlink("/opt/homebrew/Cellar/writeme-cli/bin/writeme", installPath);
        await expect(refreshInstalledCli(options(fetch))).resolves.toBeNull();

        expect(fetch).not.toHaveBeenCalled();
    });
});
