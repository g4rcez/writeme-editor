// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");

const sources = readdirSync(root, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll(path.sep, "/"))
    .filter((file) => /\.tsx?$/.test(file) && !/\.(test|spec)\.tsx?$/.test(file) && !file.startsWith("test/"))
    .map((file) => ({ file, text: readFileSync(path.join(root, file), "utf8") }));

/** Every `file:line` whose line matches `pattern`, outside the allowed files. */
function offenders(pattern: RegExp, allowed: ReadonlyArray<string> = []): Array<string> {
    return sources
        .filter(({ file }) => !allowed.includes(file))
        .flatMap(({ file, text }) =>
            text.split("\n").flatMap((line, index) => (pattern.test(line) ? [`${file}:${index + 1}`] : [])),
        );
}

const palette =
    "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const colorUtility = "bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|shadow|divide|accent|caret";
const rawColor = new RegExp(`(?<![\\w-])(?:${colorUtility})-(?:(?:${palette})-\\d{2,3}|white|black)(?![\\w-])`);

describe("source conventions", () => {
    it("colors come from design tokens, never from the raw Tailwind palette", () => {
        // Themes redefine the tokens. A palette class keeps one color in every theme and breaks contrast.
        expect(offenders(rawColor)).toEqual([]);
    });

    it("dates are formatted with Dates from @/lib/dates, not by locale", () => {
        expect(offenders(/\.toLocaleDateString\(/)).toEqual([]);
        // The allowed files format numbers, or a time that a user template asks for.
        expect(
            offenders(/\.toLocale(?:Time)?String\(/, [
                "app/components/tree-view.tsx",
                "app/components/directory-browser-dialog.tsx",
                "lib/template-utils.ts",
            ]),
        ).toEqual([]);
    });

    it("Phosphor icons are imported by their Icon-suffixed names", () => {
        const unsuffixed = sources.flatMap(({ file, text }) =>
            [...text.matchAll(/import\s+\{([^}]*)\}\s+from\s+["']@phosphor-icons\/react[^"']*["']/g)].flatMap((match) =>
                (match[1] ?? "")
                    .split(",")
                    .map((name) => name.trim())
                    .filter((name) => name && !name.startsWith("type "))
                    .map((name) => name.split(/\s+as\s+/)[0] ?? name)
                    .filter((name) => !/(?:Icon|IconProps|IconContext|IconWeight|IconBase)$/.test(name))
                    .map((name) => `${file}: ${name}`),
            ),
        );
        expect(unsuffixed).toEqual([]);
    });

    it("Dexie versions only increase and never drop a table", () => {
        // A browser that already upgraded skips an older version number, and a null store deletes user data.
        const schema = sources.find(({ file }) => file === "store/repositories/browser/dexie-db.ts")?.text ?? "";
        const versions = [...schema.matchAll(/db\.version\((\d+)\)/g)].map((match) => Number(match[1]));
        expect(versions.length).toBeGreaterThan(0);
        expect(versions).toEqual([...new Set(versions)].sort((a, b) => a - b));
        expect(schema).not.toMatch(/\.stores\(\{[^}]*:\s*null\b/);
    });
});
