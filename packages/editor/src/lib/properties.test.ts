import { describe, expect, it } from "vitest";
import {
    formatPropertyValue,
    convertPropertyValue,
    inferPropertyType,
    mergeFrontmatterMetadata,
    readProperties,
    removeProperty,
    renameProperty,
    setProperty,
    toPropertyValue,
    writeProperty,
} from "./properties";

const YAML = ["# book", "title: Dune # the first one", "tags: [scifi, classic]", "status: reading"].join("\n");

describe("properties", () => {
    it("reads the frontmatter of a note and ignores the body", () => {
        expect(readProperties("---\nstatus: done\nrating: 5\n---\n\nrating: 1")).toEqual({ status: "done", rating: 5 });
        expect(readProperties("no frontmatter")).toEqual({});
        expect(readProperties("---\n: [\n---\n")).toEqual({});
    });

    it("infers types and prefers the registered one", () => {
        expect(inferPropertyType("a", true)).toBe("checkbox");
        expect(inferPropertyType("a", 2)).toBe("number");
        expect(inferPropertyType("a", "2026-01-02")).toBe("date");
        expect(inferPropertyType("a", "2026-01-02T10:30")).toBe("datetime");
        expect(inferPropertyType("a", "[[Dune]]")).toBe("link");
        expect(inferPropertyType("a", ["x"])).toBe("list");
        expect(inferPropertyType("status", "reading", { status: { type: "select", options: [] } })).toBe("select");
    });

    it("converts between input text and YAML values", () => {
        expect(toPropertyValue("number", "4.5")).toBe(4.5);
        expect(toPropertyValue("number", "")).toBeNull();
        expect(toPropertyValue("list", "a, b,, ")).toEqual(["a", "b"]);
        expect(toPropertyValue("link", "Dune")).toBe("[[Dune]]");
        expect(formatPropertyValue("link", "[[Dune]]")).toBe("Dune");
        expect(formatPropertyValue("datetime", "2026-01-02 10:30:00")).toBe("2026-01-02T10:30");
    });

    it("keeps a value that the new type cannot hold", () => {
        expect(convertPropertyValue("12", "text", "number")).toBe(12);
        expect(convertPropertyValue("Dune", "text", "number")).toBe("Dune");
        expect(convertPropertyValue("Dune", "text", "checkbox")).toBe("Dune");
        expect(convertPropertyValue("Dune", "text", "link")).toBe("[[Dune]]");
    });

    it("changes one key and keeps comments, order and flow lists", () => {
        expect(setProperty(YAML, "status", "done")).toBe(YAML.replace("status: reading", "status: done"));
        expect(setProperty(YAML, "tags", ["scifi"])).toContain("tags: [scifi]");
        expect(setProperty(YAML, "rating", 5)).toBe(`${YAML}\nrating: 5`);
        expect(renameProperty(YAML, "status", "state")).toBe(YAML.replace("status:", "state:"));
        expect(renameProperty(YAML, "status", "title")).toBe(YAML);
        expect(removeProperty("a: 1", "a")).toBe("");
        expect(setProperty("", "a", "[[B]]")).toBe('a: "[[B]]"');
        expect(setProperty('due: ""', "due", "2026-12-20")).toBe("due: 2026-12-20");
    });

    it("writes a key into the markdown of a note and keeps the body", () => {
        expect(writeProperty("---\nstatus: new\n---\n\nBody", "status", "done")).toBe("---\nstatus: done\n---\n\nBody");
        expect(writeProperty("---\r\na: 1\r\nb: 2\r\n---\r\nBody", "b", 3)).toBe("---\r\na: 1\r\nb: 3\r\n---\r\nBody");
        expect(writeProperty("---\n\n---\nBody", "a", 1)).toBe("---\na: 1\n---\nBody");
        expect(writeProperty("Body", "a", 1)).toBe("---\na: 1\n---\n\nBody");
        expect(writeProperty("Body", "a", undefined)).toBe("Body");
    });

    it("leaves invalid YAML untouched", () => {
        expect(setProperty("a: [", "b", 1)).toBe("a: [");
    });

    it("keeps app metadata when the frontmatter replaces it", () => {
        expect(
            mergeFrontmatterMetadata({ journalDate: "2026-01-01", removed: 1 }, { status: "done" }),
        ).toEqual({ journalDate: "2026-01-01", status: "done" });
    });
});
