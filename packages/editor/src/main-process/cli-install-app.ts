import { app } from "electron";
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
// oxlint-disable-next-line eslint/no-restricted-imports -- outside packages/editor/src, so @/ cannot reach it
import teamId from "../../../../scripts/signing-team-id?raw";
import { installCli, refreshInstalledCli, type CliInstallResult, type InstallCliOptions } from "./cli-installer";

const run = promisify(execFile);

/** The macOS releases sign the CLI with the same team as the app. The other platforms are not signed. */
async function verifySignature(file: string): Promise<void> {
    const requirement = `=anchor apple generic and certificate leaf[subject.OU] = ${teamId.trim()}`;
    try {
        await run("/usr/bin/codesign", ["--verify", "--strict", "-R", requirement, file]);
    } catch {
        throw new Error("The downloaded CLI is not signed by Writeme. Nothing was installed.");
    }
}

function appCliOptions(): InstallCliOptions {
    return {
        directory: path.join(app.getPath("userData"), "cli"),
        version: app.getVersion(),
        ...(process.platform === "darwin" ? { verify: verifySignature } : {}),
    };
}

export function installCliForApp(): Promise<CliInstallResult> {
    return installCli(appCliOptions());
}

export function refreshCliForApp(): void {
    // A temporary profile, as tests use, must not take over the user's link: the CLI would live in a folder that goes away.
    if (!app.isPackaged || app.commandLine.hasSwitch("user-data-dir")) {return;}
    refreshInstalledCli(appCliOptions()).catch((error: unknown) => {
        console.warn("Could not update the installed CLI:", error);
    });
}
