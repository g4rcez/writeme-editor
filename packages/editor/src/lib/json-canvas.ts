import type { Note } from "@/store/note";
import { createNoteCard, noteIdOfCard } from "./note-cards";
import { findCompatibleNote } from "./note-lookup";

/** The open canvas format of Obsidian, https://jsoncanvas.org. */
export type CanvasNode = {
    id: string;
    type: "text" | "file" | "link" | "group";
    x: number;
    y: number;
    width: number;
    height: number;
    text?: string;
    file?: string;
    url?: string;
    label?: string;
};

export type CanvasSide = "top" | "right" | "bottom" | "left";

export type CanvasEdge = {
    id: string;
    fromNode: string;
    toNode: string;
    fromSide?: CanvasSide;
    toSide?: CanvasSide;
    fromEnd?: "none" | "arrow";
    toEnd?: "none" | "arrow";
    label?: string;
};

export type JsonCanvas = { nodes: Array<CanvasNode>; edges: Array<CanvasEdge> };

type Element = {
    id: string;
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    [key: string]: unknown;
};

const SHAPES = new Set(["rectangle", "ellipse", "diamond"]);

const relativePath = (filePath: string, root: string | null): string => {
    const path = filePath.replaceAll("\\", "/");
    const base = root ? `${root.replaceAll("\\", "/").replace(/\/$/, "")}/` : "";
    return base && path.startsWith(base) ? path.slice(base.length) : (path.split("/").pop() ?? path);
};

/** The parts of a drawing that JSON Canvas can hold. Freehand strokes, lines and images have no form there. */
export function toJsonCanvas(elements: ReadonlyArray<unknown>, notes: ReadonlyArray<Note>, root: string | null): JsonCanvas {
    const live = (elements as ReadonlyArray<Element>).filter((element) => !element.isDeleted);
    const labels = new Map(
        live.filter((e) => e.type === "text" && e.containerId).map((e) => [e.containerId as string, String(e.originalText ?? e.text)]),
    );
    const nodes: Array<CanvasNode> = [];
    for (const element of live) {
        const box = {
            id: element.id,
            x: Math.round(element.x),
            y: Math.round(element.y),
            width: Math.round(element.width),
            height: Math.round(element.height),
        };
        const link = element.link as string | null | undefined;
        const noteId = noteIdOfCard(link);
        const label = labels.get(element.id);
        if (element.type === "embeddable" && noteId) {
            const note = notes.find((item) => item.id === noteId);
            if (!note) {nodes.push({ ...box, type: "text", text: "Missing note" });}
            else {nodes.push({ ...box, type: "file", file: note.filePath ? relativePath(note.filePath, root) : `${note.title}.md` });}
        } else if (element.type === "embeddable" && link) {
            nodes.push({ ...box, type: "link", url: link });
        } else if (element.type === "text" && !element.containerId) {
            nodes.push({ ...box, type: "text", text: String(element.originalText ?? element.text) });
        } else if (element.type === "frame") {
            nodes.push({ ...box, type: "group", label: String(element.name ?? "") });
        } else if (SHAPES.has(element.type)) {
            nodes.push(label === undefined ? { ...box, type: "group" } : { ...box, type: "text", text: label });
        }
    }

    const ids = new Set(nodes.map((node) => node.id));
    const edges: Array<CanvasEdge> = [];
    for (const element of live) {
        if (element.type !== "arrow") {continue;}
        const from = (element.startBinding as { elementId?: string } | null)?.elementId;
        const to = (element.endBinding as { elementId?: string } | null)?.elementId;
        if (!from || !to || !ids.has(from) || !ids.has(to)) {continue;}
        const label = labels.get(element.id);
        edges.push({
            id: element.id,
            fromNode: from,
            toNode: to,
            fromEnd: element.startArrowhead ? "arrow" : "none",
            toEnd: element.endArrowhead ? "arrow" : "none",
            ...(label ? { label } : {}),
        });
    }
    return { nodes, edges };
}

export function parseJsonCanvas(source: string): JsonCanvas {
    const value = JSON.parse(source) as Partial<JsonCanvas> | null;
    if (!value || typeof value !== "object" || (!Array.isArray(value.nodes) && !Array.isArray(value.edges))) {
        throw new Error("This is not a JSON Canvas file.");
    }
    const isNode = (node: CanvasNode) =>
        typeof node?.id === "string" && [node.x, node.y, node.width, node.height].every(Number.isFinite);
    const nodes = (value.nodes ?? []).filter(isNode);
    const ids = new Set(nodes.map((node) => node.id));
    const edges = (value.edges ?? []).filter((edge) => ids.has(edge?.fromNode) && ids.has(edge?.toNode));
    return { nodes, edges };
}

function sidePoint(node: CanvasNode, side: CanvasSide | undefined, other: CanvasNode): [number, number] {
    const dx = other.x + other.width / 2 - (node.x + node.width / 2);
    const dy = other.y + other.height / 2 - (node.y + node.height / 2);
    const chosen = side ?? (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "bottom" : "top");
    if (chosen === "left") {return [node.x, node.y + node.height / 2];}
    if (chosen === "right") {return [node.x + node.width, node.y + node.height / 2];}
    if (chosen === "top") {return [node.x + node.width / 2, node.y];}
    return [node.x + node.width / 2, node.y + node.height];
}

const label = (containerId: string, text: string, box: { x: number; y: number; width: number; height: number }) => ({
    type: "text",
    id: `${containerId}-label`,
    containerId,
    text,
    originalText: text,
    x: box.x + 8,
    y: box.y + 8,
    width: Math.max(1, box.width - 16),
    height: 25,
    fontSize: 20,
    textAlign: "center",
    verticalAlign: "middle",
});

/** Excalidraw elements for a JSON Canvas. A file node of a known note becomes a note card. */
export function fromJsonCanvas(canvas: JsonCanvas, notes: ReadonlyArray<Note>): Array<Record<string, unknown>> {
    const elements: Array<Record<string, unknown>> = [];
    const bound = new Map<string, Array<{ id: string; type: string }>>();
    const bind = (id: string, item: { id: string; type: string }) => bound.set(id, [...(bound.get(id) ?? []), item]);

    for (const node of canvas.nodes) {
        const box = { id: node.id, x: node.x, y: node.y, width: node.width, height: node.height };
        const note = node.type === "file" && node.file ? findCompatibleNote(notes, node.file) : undefined;
        if (note) {
            elements.push(createNoteCard(note.id, box));
        } else if (node.type === "link" && node.url) {
            elements.push({ ...box, type: "embeddable", link: node.url });
        } else {
            const text = node.type === "file" ? node.file : node.type === "group" ? undefined : node.text;
            elements.push({ ...box, type: "rectangle" });
            if (text) {
                elements.push(label(node.id, text, node));
                bind(node.id, { id: `${node.id}-label`, type: "text" });
            }
        }
    }

    const byId = new Map(canvas.nodes.map((node) => [node.id, node]));
    for (const edge of canvas.edges) {
        const from = byId.get(edge.fromNode)!;
        const to = byId.get(edge.toNode)!;
        const [x1, y1] = sidePoint(from, edge.fromSide, to);
        const [x2, y2] = sidePoint(to, edge.toSide, from);
        bind(from.id, { id: edge.id, type: "arrow" });
        bind(to.id, { id: edge.id, type: "arrow" });
        elements.push({
            type: "arrow",
            id: edge.id,
            x: x1,
            y: y1,
            width: Math.abs(x2 - x1),
            height: Math.abs(y2 - y1),
            points: [
                [0, 0],
                [x2 - x1, y2 - y1],
            ],
            startBinding: { elementId: from.id, focus: 0, gap: 1 },
            endBinding: { elementId: to.id, focus: 0, gap: 1 },
            startArrowhead: edge.fromEnd === "arrow" ? "arrow" : null,
            endArrowhead: edge.toEnd === "none" ? null : "arrow",
        });
        if (edge.label) {
            elements.push(label(edge.id, edge.label, { x: (x1 + x2) / 2, y: (y1 + y2) / 2, width: 120, height: 25 }));
            bind(edge.id, { id: `${edge.id}-label`, type: "text" });
        }
    }
    return elements.map((element) => ({ ...element, boundElements: bound.get(element.id as string) ?? null }));
}
