import { describe, expect, it } from "vitest";
import { parseSharedLink, readShareDeepLink } from "./incoming-share";

describe("parseSharedLink", () => {
    it("takes the title written before the link", () => {
        expect(parseSharedLink({ text: "A good read - https://article.test/post", subject: "" })).toEqual({
            url: "https://article.test/post",
            title: "A good read",
        });
    });

    it("prefers the subject and accepts a link alone", () => {
        expect(parseSharedLink({ text: "https://article.test/post", subject: "Subject" })?.title).toBe("Subject");
        expect(parseSharedLink({ text: "https://article.test/post", subject: "" })?.title).toBeNull();
    });

    it("drops the punctuation around a link but keeps its own parentheses", () => {
        expect(parseSharedLink({ text: "(see https://article.test/post).", subject: "" })?.url).toBe(
            "https://article.test/post",
        );
        expect(parseSharedLink({ text: "https://en.wikipedia.org/wiki/Rust_(fungus)", subject: "" })?.url).toBe(
            "https://en.wikipedia.org/wiki/Rust_(fungus)",
        );
    });

    it("rejects text without a safe web link", () => {
        for (const text of ["just words", "javascript:alert(1)", "https://user:secret@article.test/", "file:///etc"]) {
            expect(parseSharedLink({ text, subject: "" })).toBeNull();
        }
    });
});

describe("readShareDeepLink", () => {
    it("decodes the link and its title", () => {
        expect(
            readShareDeepLink("writeme://share?text=https%3A%2F%2Farticle.test%2Fpost%3Fa%3D1%2B1&subject=C%2B%2B%20guide"),
        ).toEqual({ url: "https://article.test/post?a=1+1", title: "C++ guide" });
    });

    it("tells a share without a link from another kind of link", () => {
        expect(readShareDeepLink("writeme://share?text=hello")).toBeNull();
        expect(readShareDeepLink("writeme://other?text=https://article.test")).toBeUndefined();
        expect(readShareDeepLink("https://article.test/share?text=x")).toBeUndefined();
    });
});
