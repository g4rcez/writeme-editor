import fs from "node:fs/promises";
import path from "node:path";

/** English variants, including the grammatical gender files that newer Chromium ships (en_GB_NEUTER, ...). */
const englishMacLocale = /^en(?:[-_].+)?\.lproj$/;
const englishPak = /^en(?:[-_].+)?\.pak$/;

async function removeLocales(directory: string, extension: string, english: RegExp): Promise<void> {
    const names = await fs.readdir(directory).catch(() => []);
    await Promise.all(
        names
            .filter((name) => name.endsWith(extension) && !english.test(name))
            .map((name) => fs.rm(path.join(directory, name), { recursive: true, force: true })),
    );
}

/**
 * Keeps only the English Chromium locales in an extracted Electron distribution. It must run before the app is signed,
 * because a signature covers these files.
 */
export async function pruneElectronLocales(electronPath: string): Promise<void> {
    const entries = await fs.readdir(electronPath);
    const apps = entries.filter((name) => name.endsWith(".app"));
    for (const app of apps) {
        const contents = path.join(electronPath, app, "Contents");
        await removeLocales(path.join(contents, "Resources"), ".lproj", englishMacLocale);
        await removeLocales(
            path.join(contents, "Frameworks/Electron Framework.framework/Versions/A/Resources"),
            ".lproj",
            englishMacLocale,
        );
    }
    await removeLocales(path.join(electronPath, "locales"), ".pak", englishPak);
}
