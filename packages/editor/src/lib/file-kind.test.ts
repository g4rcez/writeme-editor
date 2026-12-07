import { describe, expect, it } from "vitest";
import { classifyFile } from "@/lib/file-kind";

describe("classifyFile", () => {
    it("opens markdown and latex as documents", () => {
        expect(classifyFile("/notes/a.md")).toEqual({ kind: "document" });
        expect(classifyFile("/notes/a.MDX")).toEqual({ kind: "document" });
        expect(classifyFile("/notes/paper.tex")).toEqual({ kind: "document" });
    });

    it("opens json as a json note", () => {
        expect(classifyFile("/tmp/data.json")).toEqual({ kind: "json" });
        expect(classifyFile(String.raw`C:\tmp\DATA.JSON`)).toEqual({ kind: "json" });
    });

    it("opens images, video and pdf in the media preview", () => {
        expect(classifyFile("/pics/a.png")).toEqual({ kind: "media", mediaType: "image", mimeType: "image/png" });
        expect(classifyFile("/pics/a.JPG")).toEqual({ kind: "media", mediaType: "image", mimeType: "image/jpeg" });
        expect(classifyFile("/v/clip.mov")).toEqual({ kind: "media", mediaType: "video", mimeType: "video/quicktime" });
        expect(classifyFile("/docs/a.pdf")).toEqual({ kind: "media", mediaType: "pdf", mimeType: "application/pdf" });
    });

    it("treats anything else as plain text", () => {
        expect(classifyFile("/tmp/prompt.txt")).toEqual({ kind: "text" });
        expect(classifyFile("/tmp/Makefile")).toEqual({ kind: "text" });
        expect(classifyFile("/tmp/.gitignore")).toEqual({ kind: "text" });
        expect(classifyFile("/tmp/dir.png/prompt")).toEqual({ kind: "text" });
    });
});
