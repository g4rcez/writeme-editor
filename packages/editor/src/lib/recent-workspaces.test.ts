import { describe, expect, it } from "vitest";
import { MAX_RECENT_WORKSPACES, otherWorkspaces, rememberWorkspaces, workspaceName } from "./recent-workspaces";

describe("recent workspaces", () => {
    it("puts the folder that was just opened first, and the one it left second", () => {
        expect(rememberWorkspaces(["/a", "/b"], "/old", "/new")).toEqual(["/new", "/old", "/a", "/b"]);
    });

    it("keeps a folder once, moving it to the front", () => {
        expect(rememberWorkspaces(["/a", "/b", "/c"], "/c")).toEqual(["/c", "/a", "/b"]);
    });

    it("ignores local notes, which are not a folder, and trailing slashes", () => {
        expect(rememberWorkspaces(["/a"], null, "/b/")).toEqual(["/b", "/a"]);
        expect(rememberWorkspaces(["/a"], null, "  ")).toEqual(["/a"]);
    });

    it("forgets the oldest ones past the limit", () => {
        const many = Array.from({ length: MAX_RECENT_WORKSPACES }, (_, index) => `/w${index}`);

        const next = rememberWorkspaces(many, "/fresh");

        expect(next).toHaveLength(MAX_RECENT_WORKSPACES);
        expect(next[0]).toBe("/fresh");
        expect(next).not.toContain(`/w${MAX_RECENT_WORKSPACES - 1}`);
    });

    it("lists the others without the open one", () => {
        expect(otherWorkspaces(["/a", "/b"], "/a/")).toEqual(["/b"]);
        expect(otherWorkspaces(["/a", "/b"], null)).toEqual(["/a", "/b"]);
    });

    it("names a folder by its last part, on every platform", () => {
        expect(workspaceName("/Users/ana/notes")).toBe("notes");
        expect(workspaceName(String.raw`C:\Users\ana\work`)).toBe("work");
        expect(workspaceName("/")).toBe("/");
    });
});
