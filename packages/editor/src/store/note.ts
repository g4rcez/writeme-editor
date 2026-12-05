import { v7 as uuid } from "uuid";
import type { NoteSnapshot } from "./note-history";
import type { EntityBase, Repository } from "./repository";

export enum NoteType {
    note = "note",
    quick = "quick",
    math = "math",
    "read-it-later" = "read-it-later",
    template = "template",
    json = "json",
    freehand = "freehand",
    task = "task",
    pdf = "pdf",
    excalidraw = "excalidraw",
    "meeting-note" = "meeting-note",
}

export class Note implements EntityBase {
    public readonly type = "__writeme_note";
    /** Set on list entries whose content was not read. `declare` keeps it off every other note. */
    declare public isStub?: true;

    private constructor(
        public title: string,
        public content: string,
        public readonly id: string,
        public readonly project: string,
        public readonly createdAt: Date,
        public updatedAt: Date,
        public filePath: string | null,
        public fileSize: number,
        public lastSynced: Date | null,
        public tags: Array<string>,
        public createdBy: string,
        public updatedBy: string,
        public noteType: NoteType,
        public url: string | null,
        public description: string | null,
        public favicon: string | null,
        public metadata: Record<string, unknown> = {},
        public favorite: boolean = false,
        public deletedAt: Date | null = null,
    ) {}

    public static new(
        title: string,
        content: string,
        noteType: NoteType = NoteType.note,
        url: string | null = null,
        description: string | null = null,
        favicon: string | null = null,
        metadata: Record<string, unknown> = {},
        favorite: boolean = false,
    ) {
        const now = new Date();
        return new Note(
            title,
            content,
            uuid(),
            "",
            now,
            now,
            null,
            0,
            null,
            [],
            "user",
            "user",
            noteType,
            url,
            description,
            favicon,
            metadata,
            favorite,
            null,
        );
    }

    public setContent(content: string) {
        this.content = content;
        this.updatedAt = new Date();
        this.fileSize = content.length;
    }

    public setTitle(title: string) {
        this.title = title;
        this.updatedAt = new Date();
    }

    public setFilePath(path: string, synced: Date) {
        this.filePath = path;
        this.lastSynced = synced;
    }

    public addTag(tag: string) {
        if (!this.tags.includes(tag)) {
            this.tags.push(tag);
            this.updatedAt = new Date();
        }
    }

    public removeTag(tag: string) {
        const originalLength = this.tags.length;
        this.tags = this.tags.filter((t) => t !== tag);
        if (this.tags.length !== originalLength) {
            this.updatedAt = new Date();
        }
    }

    public static parse(a: Partial<Note>): Note {
        const note = new Note(
            a.title || "Untitled",
            a.content || "",
            a.id || uuid(),
            a.project || "",
            a.createdAt ? new Date(a.createdAt) : new Date(),
            a.updatedAt ? new Date(a.updatedAt) : new Date(),
            a.filePath || null,
            a.fileSize || 0,
            a.lastSynced ? new Date(a.lastSynced) : null,
            a.tags || [],
            a.createdBy || "user",
            a.updatedBy || "user",
            a.noteType || NoteType.note,
            a.url || null,
            a.description || null,
            a.favicon || null,
            a.metadata || {},
            a.favorite || false,
            a.deletedAt ? new Date(a.deletedAt) : null,
        );
        if (a.isStub && !a.content) {note.isStub = true;}
        return note;
    }
}

/** A note whose content was not read. It must never be edited, and saving it reads the content back first. */
export function isNoteStub(note: Pick<Note, "isStub" | "content"> | null | undefined): boolean {
    return note?.isStub === true && !note.content;
}

export function toNoteStub(note: Partial<Note>): Note {
    return Note.parse({ ...note, content: "", isStub: true });
}

export type NoteDeletionOutcome = { deleted: number; failed: number };

export interface INoteRepository extends Repository<Note> {
    /** The notes for lists. In a folder workspace they are stubs, without content: see `isNoteStub`. */
    list: () => Promise<Array<Note>>;
    getRecentNotes: (limit?: number) => Promise<Array<Note>>;
    /** Electron filesystem storage only: reloads just the files added or removed since `known` was loaded. */
    syncWorkspaceDelta?: (known: ReadonlyArray<Note>) => Promise<Array<Note> | null>;
    getLatestQuicknote: () => Promise<Note | null>;
    getQuicknoteByDate: (date: Date) => Promise<Note | null>;
    getTemplates: () => Promise<Array<Note>>;
    updateContent: (id: string, content: string) => Promise<void>;
    updateMetadata: (id: string, metadata: Record<string, unknown>) => Promise<void>;
    updateContentIfUnchanged: (
        id: string,
        expected: { title: string; updatedAt: Date; content: string },
        content: string,
    ) => Promise<Note | null>;
    getHistory: (noteId: string) => Promise<Array<NoteSnapshot>>;
    restoreSnapshot: (noteId: string, snapshotId: string) => Promise<Note | null>;
    getTrashed: () => Promise<Array<Note>>;
    hardDelete: (id: string) => Promise<boolean>;
    restore: (id: string) => Promise<Note | null>;
    emptyTrash: () => Promise<NoteDeletionOutcome>;
    purgeBefore: (cutoff: Date) => Promise<NoteDeletionOutcome>;
}
