import {
    collectNoteConnections,
    createMissingNote,
    linkMention,
    repairReference,
    type NoteConnection,
} from "@/lib/note-connections";
import type { Note } from "@/store/note";
import { openNote } from "../open-note";
import { pickerDispatch } from "../picker-store";
import type { PickerAction, PickerEnv, PickerItem, PickerSource } from "../types";
import { fuzzyFilter } from "./fuzzy-filter";
import { notifyDone, reportFailure } from "./notify";

const SECTION_TITLES: Record<NoteConnection["kind"], string> = {
    outgoing: "Links from this note",
    incoming: "Links to this note",
    file: "Files this note refers to",
    unresolved: "Unresolved references",
    "unresolved-file": "Unresolved references",
    mention: "Unlinked mentions",
};

const FILE_STATUS_TEXT = {
    missing: "Missing from the workspace",
    "outside-workspace": "Outside the workspace",
    unavailable: "Availability unknown",
    checking: "Checking…",
    available: "No matching note in the workspace",
} as const;

const refreshAfter = async (work: Promise<unknown>, done: string): Promise<void> => {
    try {
        await work;
        notifyDone(done);
        pickerDispatch.reload();
    } catch (error) {
        reportFailure(error, "Could not update the connection. Try again.");
    }
};

/** The rows of one connection: usually one, and for a reference that several notes could answer, one more per note to choose. */
function connectionItems(connection: NoteConnection, note: Note, env: PickerEnv): Array<PickerItem> {
    const item = connectionItem(connection, note, env);
    if (connection.kind !== "unresolved" || connection.candidates.length === 0) {return [item];}
    const { reference, candidates } = connection;
    const choices = candidates.map((candidate): PickerItem => ({
        note: candidate,
        id: `repair:${reference.from}:${candidate.id}`,
        title: `Link to ${candidate.title || "Untitled"}`,
        subtitle: reference.raw,
        tag: "Choose",
        keepOpen: true,
        run: () => refreshAfter(repairReference(note, reference, candidate), "Link updated."),
    }));
    return [item, ...choices];
}

function connectionItem(connection: NoteConnection, note: Note, env: PickerEnv): PickerItem {
    const { navigate } = env.commandContext;
    const open = (target: Note) => () => openNote(target.id, navigate);
    switch (connection.kind) {
        case "outgoing":
            return {
                note: connection.note,
                id: `out:${connection.note.id}`,
                title: connection.note.title || "Untitled",
                tag: connection.references > 1 ? `Link ×${connection.references}` : "Link",
                run: open(connection.note),
            };
        case "incoming":
            return {
                note: connection.note,
                id: `in:${connection.note.id}`,
                title: connection.note.title || "Untitled",
                subtitle: connection.excerpt,
                tag: "Backlink",
                run: open(connection.note),
            };
        case "file":
            return {
                note: connection.note,
                id: `file:${connection.reference.from}`,
                title: connection.reference.label || connection.reference.path,
                subtitle: connection.reference.path,
                tag: "File",
                run: open(connection.note),
            };
        case "unresolved": {
            const { reference, candidates } = connection;
            const create = (): Promise<void> =>
                refreshAfter(createMissingNote(note, reference), "Note created.");
            const actions: Array<PickerAction> =
                candidates.length === 0 ? [{ id: "create", label: "create note", code: "KeyN", key: "Alt+N", run: create }] : [];
            return {
                actions,
                id: `unresolved:${reference.from}`,
                title: reference.raw,
                subtitle: candidates.length > 1 ? "More than one matching note." : "No matching note yet.",
                tag: "Unresolved",
                keepOpen: true,
                run: candidates.length === 0 ? create : () => undefined,
            };
        }
        case "unresolved-file":
            return {
                actions: [],
                id: `unresolved-file:${connection.reference.from}`,
                title: connection.reference.label || connection.reference.path,
                subtitle: `${connection.reference.path} · ${FILE_STATUS_TEXT[connection.status]}`,
                tag: "File",
                keepOpen: true,
                run: () => undefined,
            };
        case "mention": {
            const { mention } = connection;
            const link = (): Promise<void> => refreshAfter(linkMention(mention, note), "Link added.");
            return {
                note: mention.source,
                id: `mention:${mention.source.id}:${mention.from}`,
                title: mention.source.title || "Untitled",
                subtitle: mention.excerpt,
                tag: "Mention",
                actions: [{ id: "link", label: "link it", code: "KeyL", key: "Alt+L", run: link }],
                run: open(mention.source),
            };
        }
    }
}

export const linksSource: PickerSource = {
    id: "links",
    label: "Links",
    dialogName: "Links and backlinks",
    placeholder: "Links, backlinks and mentions of this note…",
    empty: (_query, env) => {
        if (!env.note) {return "Open a note to see its links.";}
        return env.data.contentsReady ? "This note has no links, backlinks or mentions." : "Reading your notes…";
    },
    items(query, env) {
        const note = env.note;
        if (!note) {return [];}
        const { items } = collectNoteConnections({
            note,
            notes: env.notes,
            directory: env.directory,
            fileStatuses: env.data.fileStatuses,
            contentsReady: env.data.contentsReady,
        });
        const rows = items.flatMap((connection) =>
            connectionItems(connection, note, env).map((item) => ({ kind: SECTION_TITLES[connection.kind], item })),
        );
        const filtered = new Set(fuzzyFilter(rows.map((row) => row.item), query, (item) => `${item.title} ${item.subtitle ?? ""}`));
        const result: Array<PickerItem> = [];
        let section = "";
        for (const { kind, item } of rows) {
            if (!filtered.has(item)) {continue;}
            if (kind !== section) {
                section = kind;
                result.push({ id: `section:${kind}`, header: true, title: kind, run: () => undefined });
            }
            result.push(item);
        }
        return result;
    },
};

