import { isMap, isScalar, isSeq, parse, parseDocument, type Document } from "yaml";

export const PROPERTY_TYPES = [
    "text",
    "number",
    "date",
    "datetime",
    "checkbox",
    "list",
    "select",
    "link",
    "multiline",
    "object",
] as const;

export type PropertyType = (typeof PROPERTY_TYPES)[number];

export type PropertyDefinition = { type: PropertyType; options: Array<string> };

export type PropertyRegistry = Record<string, PropertyDefinition>;

const FRONTMATTER = /^﻿?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
const NOTE_LINK = /^\[\[([^\]\n]+)\]\]$/;

/** Frontmatter keys as a record. Invalid YAML, a list or a scalar give an empty record. */
export function parseProperties(yaml: string): Record<string, unknown> {
    try {
        const parsed: unknown = parse(yaml);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : {};
    } catch {
        return {};
    }
}

export function readProperties(content: string): Record<string, unknown> {
    const match = FRONTMATTER.exec(content);
    return match ? parseProperties(match[1]!) : {};
}

const noteCache = new WeakMap<{ content: string }, Record<string, unknown>>();

/** `readProperties` for a note, parsed once per note object. The store replaces the object when the note changes. */
export function noteProperties(note: { content: string }): Record<string, unknown> {
    let properties = noteCache.get(note);
    if (!properties) {
        properties = readProperties(note.content);
        noteCache.set(note, properties);
    }
    return properties;
}

export function isEditableYaml(yaml: string): boolean {
    const document = parseDocument(yaml);
    return document.errors.length === 0 && (document.contents === null || isMap(document.contents));
}

export function linkTarget(value: unknown): string | null {
    if (typeof value !== "string") {return null;}
    return NOTE_LINK.exec(value)?.[1] ?? null;
}

export function inferPropertyType(key: string, value: unknown, registry: PropertyRegistry = {}): PropertyType {
    const registered = registry[key];
    if (registered) {return registered.type;}
    if (typeof value === "boolean") {return "checkbox";}
    if (typeof value === "number") {return "number";}
    if (Array.isArray(value)) {
        return value.every((item) => ["boolean", "number", "string"].includes(typeof item)) ? "list" : "object";
    }
    if (value && typeof value === "object") {return "object";}
    if (typeof value !== "string") {return "text";}
    if (DATE.test(value)) {return "date";}
    if (DATETIME.test(value)) {return "datetime";}
    if (linkTarget(value)) {return "link";}
    return value.includes("\n") ? "multiline" : "text";
}

/** The value of a property as the text that its input shows. */
export function formatPropertyValue(type: PropertyType, value: unknown): string {
    if (value === null || value === undefined) {return "";}
    if (Array.isArray(value) && type !== "object") {return value.join(", ");}
    if (typeof value === "object") {return JSON.stringify(value);}
    const text = String(value);
    if (type === "link") {return linkTarget(text) ?? text;}
    if (type === "datetime") {return text.replace(" ", "T").slice(0, 16);}
    return text;
}

/** The YAML value for the text of an input. */
export function toPropertyValue(type: PropertyType, input: string): unknown {
    switch (type) {
        case "number": {
            const number = Number(input);
            return input.trim() === "" || Number.isNaN(number) ? null : number;
        }
        case "checkbox":
            return input === "true";
        case "list":
            return input
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean);
        case "link": {
            const title = input.trim();
            if (!title) {return "";}
            return linkTarget(title) ? title : `[[${title}]]`;
        }
        case "object":
            try {
                return parse(input) ?? null;
            } catch {
                return input;
            }
        default:
            return input;
    }
}

/** The value after a type change. It stays as it was when the new type cannot hold it. */
export function convertPropertyValue(value: unknown, from: PropertyType, to: PropertyType): unknown {
    const text = formatPropertyValue(from, value);
    if (to === "checkbox" && !["", "true", "false"].includes(text)) {return value;}
    const next = toPropertyValue(to, text);
    return next === null && text !== "" ? value : next;
}

function editYaml(yaml: string, edit: (document: Document) => void): string {
    const document = parseDocument(yaml);
    if (document.errors.length > 0 || (document.contents !== null && !isMap(document.contents))) {return yaml;}
    edit(document);
    if (!isMap(document.contents) || document.contents.items.length === 0) {return "";}
    return document.toString({ flowCollectionPadding: false, lineWidth: 0 }).replace(/\n$/, "");
}

export function setProperty(yaml: string, key: string, value: unknown): string {
    return editYaml(yaml, (document) => {
        const previous = document.get(key, true);
        if (!Array.isArray(value)) {
            // A new node drops the quotes of an empty value, which `due: ""` would otherwise pass on to the date.
            const wasEmpty = isScalar(previous) && previous.value === "";
            document.set(key, wasEmpty ? document.createNode(value) : value);
            return;
        }
        const node = document.createNode(value);
        if (isSeq(previous)) {node.flow = previous.flow;}
        document.set(key, node);
    });
}

export function removeProperty(yaml: string, key: string): string {
    return editYaml(yaml, (document) => {
        if (isMap(document.contents)) {document.delete(key);}
    });
}

export function renameProperty(yaml: string, from: string, to: string): string {
    const next = to.trim();
    if (!next || next === from || Object.hasOwn(parseProperties(yaml), next)) {return yaml;}
    return editYaml(yaml, (document) => {
        if (!isMap(document.contents)) {return;}
        const pair = document.contents.items.find((item) => String(isScalar(item.key) ? item.key.value : item.key) === from);
        if (pair) {pair.key = document.createNode(next);}
    });
}

/** The markdown with one frontmatter key set, or removed when `value` is undefined. Adds the frontmatter if needed. */
export function writeProperty(content: string, key: string, value: unknown): string {
    const edit = (yaml: string) => (value === undefined ? removeProperty(yaml, key) : setProperty(yaml, key, value));
    const match = FRONTMATTER.exec(content);
    if (!match) {
        const yaml = edit("");
        return yaml ? `---\n${yaml}\n---\n${content ? `\n${content}` : ""}` : content;
    }
    const yaml = match[1]!;
    const next = edit(yaml);
    if (next === yaml) {return content;}
    const start = content.indexOf("\n") + 1;
    const eol = match[0].includes("\r\n") ? "\r\n" : "\n";
    return content.slice(0, start) + next.replaceAll(/\r?\n/g, eol) + content.slice(start + yaml.length);
}

/** Notes as query rows see them: with their frontmatter under `properties`. */
export function withProperties<T extends { content: string }>(notes: ReadonlyArray<T>) {
    return notes.map((note) => ({ ...note, properties: noteProperties(note) }));
}

/** Keys the app keeps in `note.metadata` that do not come from the frontmatter. */
const APP_METADATA_KEYS = [
    "commentReferenceHrefs",
    "commentSourceId",
    "journalDate",
    "meetingTranscript",
    "readItLater",
    "readItLaterSource",
    "rssFeedId",
    "rssItemId",
];

export function mergeFrontmatterMetadata(
    current: Record<string, unknown> | undefined,
    frontmatter: Record<string, unknown>,
): Record<string, unknown> {
    const kept = APP_METADATA_KEYS.filter((key) => current && Object.hasOwn(current, key)).map(
        (key) => [key, current![key]] as const,
    );
    return { ...Object.fromEntries(kept), ...frontmatter };
}
