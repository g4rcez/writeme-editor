import { describe, expect, it } from "vitest";
import { Note } from "@/store/note";
import { fromJsonCanvas, parseJsonCanvas, toJsonCanvas } from "./json-canvas";
import { noteCardLink, noteIdOfCard } from "./note-cards";

const dune = Note.parse({ id: "n1", title: "Dune", filePath: "/vault/books/Dune.md" });

const CANVAS = {
    nodes: [
        { id: "card", type: "file" as const, file: "books/Dune.md", x: 0, y: 0, width: 300, height: 200 },
        { id: "idea", type: "text" as const, text: "An idea", x: 500, y: 0, width: 200, height: 100 },
        { id: "site", type: "link" as const, url: "https://example.com", x: 0, y: 400, width: 300, height: 200 },
        { id: "area", type: "group" as const, x: -50, y: -50, width: 900, height: 700 },
    ],
    edges: [{ id: "edge", fromNode: "card", toNode: "idea", fromEnd: "none" as const, toEnd: "arrow" as const, label: "about" }],
};

describe("JSON Canvas", () => {
    it("reads note cards by their id", () => {
        expect(noteIdOfCard(noteCardLink("a b"))).toBe("a b");
        expect(noteIdOfCard("https://example.com")).toBeNull();
    });

    it("turns a canvas into drawing elements and back without losing nodes or edges", () => {
        const elements = fromJsonCanvas(CANVAS, [dune]);
        expect(elements.find((element) => element.id === "card")).toMatchObject({ type: "embeddable", link: noteCardLink("n1") });
        expect(elements.find((element) => element.id === "idea")).toMatchObject({
            boundElements: [{ id: "idea-label", type: "text" }, { id: "edge", type: "arrow" }],
        });
        expect(toJsonCanvas(elements, [dune], "/vault")).toEqual(CANVAS);
    });

    it("keeps the path of an unknown file as text and drops deleted elements", () => {
        const elements = fromJsonCanvas({ nodes: [CANVAS.nodes[0]!], edges: [] }, []);
        expect(toJsonCanvas(elements, [], null).nodes[0]).toMatchObject({ type: "text", text: "books/Dune.md" });
        expect(toJsonCanvas([{ ...elements[0], isDeleted: true }], [], null).nodes).toEqual([]);
    });

    it("rejects other JSON and edges to nowhere", () => {
        expect(() => parseJsonCanvas("{}")).toThrow("not a JSON Canvas");
        expect(parseJsonCanvas(JSON.stringify({ nodes: [CANVAS.nodes[1]], edges: CANVAS.edges })).edges).toEqual([]);
    });
});
