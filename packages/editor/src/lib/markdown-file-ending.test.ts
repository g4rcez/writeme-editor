import { describe, expect, it } from "vitest";
import { withSavedEnding } from "./markdown-file-ending";

describe("withSavedEnding", () => {
    it.each([
        ["a final newline", "# A\n\nBody.\n", "# A\n\nBody."],
        ["Windows line endings", "# A\r\n\r\nBody.\r\n", "# A\n\nBody."],
        ["several final newlines", "# A\n\n\n", "# A"],
    ])("returns the saved content when only %s differs", (_name, saved, serialized) => {
        expect(withSavedEnding(saved, serialized)).toBe(saved);
    });

    it("keeps the final newline of an edited note", () => {
        expect(withSavedEnding("Body.\n", "Body, edited.")).toBe("Body, edited.\n");
    });

    it("adds no newline to a note that had none", () => {
        expect(withSavedEnding("Body.", "Body, edited.")).toBe("Body, edited.");
        expect(withSavedEnding("", "First words.")).toBe("First words.");
    });
});
