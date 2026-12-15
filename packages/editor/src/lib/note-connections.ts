import type { Note } from "@/store/note";
import { formatNoteHref, formatNoteMention } from "@/lib/markdown-links";
import { type ConnectionRepair, applyConnectionRepair, createConnectionTarget } from "@/lib/note-connection-actions";
import {
    extractWorkspaceFileReferences,
    findIncomingNoteLinks,
    findUnlinkedNoteMentions,
    findUnresolvedNoteLinks,
    resolveNoteLinks,
    type NoteLinkReference,
    type UnlinkedNoteMention,
    type WorkspaceFileReference,
} from "@/lib/note-links";
import { formatObsidianLink, parseObsidianLink } from "@/lib/obsidian-links";
import { joinImportPath } from "@/lib/obsidian-import";
import { isElectron } from "@/lib/is-electron";
import { type WorkspaceFileStatus, workspaceFileStatusKey } from "@/lib/workspace-file-status";

export type NoteConnection =
    | { kind: "outgoing"; note: Note; references: number }
    | { kind: "incoming"; note: Note; excerpt: string }
    | { kind: "file"; reference: WorkspaceFileReference; note: Note }
    | { kind: "unresolved"; reference: NoteLinkReference; candidates: Array<Note> }
    | { kind: "unresolved-file"; reference: WorkspaceFileReference; status: WorkspaceFileStatus }
    | { kind: "mention"; mention: UnlinkedNoteMention };

export type NoteConnections = {
    items: Array<NoteConnection>;
    /** The text of the other notes was needed for incoming links and mentions, and is not all loaded yet. */
    waitingForContents: boolean;
};

type CollectParams = {
    note: Note;
    notes: ReadonlyArray<Note>;
    directory: string | null;
    fileStatuses: Readonly<Record<string, WorkspaceFileStatus>>;
    /** False while the content of the listed notes is still being read. */
    contentsReady: boolean;
};

/** Every connection of a note, in the order of the context pane: links, backlinks, files, unresolved and mentions. */
export function collectNoteConnections({ note, notes, directory, fileStatuses, contentsReady }: CollectParams): NoteConnections {
    const items: Array<NoteConnection> = [];
    for (const link of resolveNoteLinks(note, notes)) {
        items.push({ kind: "outgoing", note: link.note, references: link.references.length });
    }
    if (contentsReady) {
        for (const link of findIncomingNoteLinks(note, notes)) {items.push({ kind: "incoming", ...link });}
    }

    const references = extractWorkspaceFileReferences(note.content);
    for (const reference of references) {
        const status =
            fileStatuses[workspaceFileStatusKey(directory, reference.path)] ??
            (directory && isElectron() ? "checking" : "unavailable");
        const filePath = directory ? joinImportPath(directory, reference.path) : null;
        const target = status === "available" && filePath ? notes.find((candidate) => candidate.filePath === filePath) : undefined;
        if (target) {
            items.push({ kind: "file", reference, note: target });
        } else if (
            status === "missing" ||
            status === "outside-workspace" ||
            (status === "available" && !target) ||
            (status === "unavailable" && directory !== null && isElectron())
        ) {
            items.push({ kind: "unresolved-file", reference, status });
        }
    }

    for (const unresolved of findUnresolvedNoteLinks(note, notes)) {items.push({ kind: "unresolved", ...unresolved });}
    if (contentsReady) {
        for (const mention of findUnlinkedNoteMentions(note, notes)) {items.push({ kind: "mention", mention });}
    }
    return { items, waitingForContents: !contentsReady };
}

/** The text that replaces an unresolved reference when it points at `target`. */
export function replacementForReference(reference: NoteLinkReference, target: Note): string {
    if (reference.kind === "id") {
        if (!reference.markdown) {return formatNoteMention(target.id, reference.label, reference.subpath);}
        const title = reference.markdown.title
            ? ` "${reference.markdown.title.replaceAll("\\", String.raw`\\`).replaceAll('"', String.raw`\"`)}"`
            : "";
        return `[${reference.markdown.label}](${formatNoteHref(target.id, reference.subpath)}${title})`;
    }
    const parsed = parseObsidianLink(reference.raw);
    return formatObsidianLink({
        target: target.id,
        embed: parsed?.embed,
        subpath: parsed?.subpath,
        alias: parsed?.alias ?? parsed?.display ?? reference.target,
    });
}

/** Points an unresolved reference of `source` at `target`. */
export async function repairReference(source: Note, reference: NoteLinkReference, target: Note): Promise<Note | null> {
    const repair: ConnectionRepair = {
        source,
        target,
        from: reference.from,
        to: reference.to,
        replacement: replacementForReference(reference, target),
    };
    return applyConnectionRepair(repair);
}

/**
 * Creates the note that an unresolved reference names. A reference by id is then repaired to point at it; a link by
 * name finds it by name from now on.
 */
export async function createMissingNote(source: Note, reference: NoteLinkReference): Promise<Note> {
    const target = await createConnectionTarget(reference.kind === "wiki" ? reference.target : reference.label);
    if (reference.kind === "id") {await repairReference(source, reference, target);}
    return target;
}

/** Turns one mention of `target` in another note into a link to it. */
export function linkMention(mention: UnlinkedNoteMention, target: Note): Promise<Note | null> {
    return applyConnectionRepair({
        source: mention.source,
        target,
        from: mention.from,
        to: mention.to,
        replacement: formatNoteMention(target.id, mention.text),
    });
}
