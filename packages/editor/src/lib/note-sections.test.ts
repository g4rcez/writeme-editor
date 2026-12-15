import { describe, expect, it } from "vitest";
import { extractSection } from "./note-sections";

const NOTE = `---
title: x
---
Intro ^intro

# One
First paragraph
continues here ^p1

- item ^li
  - child
- other

## Two
Inside two

\`\`\`
# not a heading ^code
\`\`\`
^fence

# Three
Last`;

describe("extractSection", () => {
    it("returns the whole note without its frontmatter", () => {
        const whole = extractSection(NOTE, null)!;
        expect(whole.startsWith("Intro\n")).toBe(true);
        expect(whole).toContain("# not a heading ^code");
    });

    it("returns a heading with its subsections", () => {
        const section = extractSection(NOTE, "#one")!;
        expect(section.startsWith("# One")).toBe(true);
        expect(section).toContain("Inside two");
        expect(section).not.toContain("# Three");
        expect(extractSection(NOTE, "#One#Two")!.startsWith("## Two")).toBe(true);
        expect(extractSection(NOTE, "#not a heading ^code")).toBeNull();
    });

    it("returns a paragraph, a list item with its children, or the block above a lone id", () => {
        expect(extractSection(NOTE, "#^intro")).toBe("Intro");
        expect(extractSection(NOTE, "#^p1")).toBe("First paragraph\ncontinues here");
        expect(extractSection(NOTE, "^li")).toBe("- item\n  - child");
        expect(extractSection(NOTE, "#^fence")).toBe("```\n# not a heading ^code\n```");
    });

    it("returns null when the part is missing", () => {
        expect(extractSection(NOTE, "#Four")).toBeNull();
        expect(extractSection(NOTE, "#^nope")).toBeNull();
    });
});
