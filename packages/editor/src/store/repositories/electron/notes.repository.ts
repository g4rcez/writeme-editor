import { findDailyQuickNote } from "@/lib/journal-date";
import { mapConcurrent } from "@/lib/map-concurrent";
import type { NoteSnapshot } from "../../note-history";
import type { EntityBase } from "../../repository";
import type { ITabRepository } from "../entities/tab";
import { generateNotePath, getUniqueFilePath } from "../../../lib/file-utils";
import { canonicalImportPath, isPathWithinImportRoot } from "../../../lib/obsidian-import";
import { getStorageMode } from "../../../lib/storage-mode";
import { isTaskNoteMarkdown } from "../../../lib/task-note-markdown";
import { getWorkspaceDocumentTitle, isWorkspaceDocumentFile } from "../../../types/workspace-files";
import { type INoteRepository, isNoteStub, Note, NoteType, type NoteDeletionOutcome, toNoteStub } from "../../note";
import { SettingsService } from "../../settings";
import { ElectronStorageAdapter } from "../adapters/electron.adapter";
import { BaseRepository } from "../base.repository";

const WORKSPACE_READ_CONCURRENCY = 16;

type WorkspaceFile = {
    name: string;
    path: string;
    relativePath: string;
    lastModified?: Date | string;
    fileSize?: number;
};

/** Whether the file on disk differs from what its metadata row last saw. */
function hasFileChanged(file: WorkspaceFile, metadata: Note | undefined): boolean {
    if (!metadata?.lastSynced || file.lastModified === undefined) {return true;}
    return (
        new Date(metadata.lastSynced).getTime() !== new Date(file.lastModified).getTime() ||
        metadata.fileSize !== file.fileSize
    );
}

type WorkspaceNotesResult = {
    complete: boolean;
    filePaths: Set<string>;
    notes: Map<string, Note>;
};

export class NotesRepository extends BaseRepository<Note> implements INoteRepository {
    async updateMetadata(id: string, metadata: Record<string, unknown>): Promise<void> {
        await window.electronAPI.db.notes.updateMetadata(id, metadata);
    }

    private filesystemLoadPromise: Promise<WorkspaceNotesResult> | null = null;
    private listPromise: Promise<Array<Note>> | null = null;
    /** Workspace scans run one at a time: two at once would index the same new file twice. */
    private scanQueue: Promise<unknown> = Promise.resolve();

    public constructor(private readonly tabsRepository: ITabRepository) {
        super(new ElectronStorageAdapter(), "notes", (a, b) => +b.updatedAt - +a.updatedAt);
    }

    private enqueueScan<T>(scan: () => Promise<T>): Promise<T> {
        const result = this.scanQueue.then(scan);
        this.scanQueue = result.catch(() => undefined);
        return result;
    }

    /** A stub has no content to write. It takes the saved one, so a save from a list never empties a note. */
    private async fillStub(item: Note): Promise<void> {
        if (isNoteStub(item)) {
            const saved = await this.getOne(item.id);
            if (!saved) {throw new Error(`Could not read "${item.title}", so it was not changed.`);}
            item.content = saved.content;
        }
        delete item.isStub;
    }

    private async saveSnapshot(noteId: string, content: string, createdAt: Date): Promise<void> {
        await window.electronAPI.db.notes.saveSnapshot(noteId, content, createdAt.toISOString());
    }

    override async save(item: Note): Promise<Note> {
        await this.fillStub(item);
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);

        if (mode === "filesystem") {
            if (!item.filePath) {
                const rootDir =
                    item.noteType === "quick" || item.noteType === "math"
                        ? (settings.quicknotesDirectory ?? `${settings.directory!}/quicknotes`)
                        : settings.directory!;
                const filePath = generateNotePath(rootDir, item.title);
                const uniquePath = await getUniqueFilePath(filePath, async (path) => {
                    const result = await window.electronAPI.fs.statFile(path);
                    return result.exists;
                });
                const writeResult = await window.electronAPI.fs.writeFile(
                    uniquePath,
                    typeof item.content === "string" ? item.content : "",
                );
                if (!writeResult.success) {
                    throw new Error(`Failed to write file: ${writeResult.error}`);
                }
                item.filePath = uniquePath;
                item.fileSize = writeResult.fileSize;
                item.lastSynced = new Date(writeResult.lastModified);
            } else {
                item.fileSize = item.fileSize || (typeof item.content === "string" ? item.content.length : 0);
                item.lastSynced = item.lastSynced || new Date();
            }
            item.createdBy = settings.defaultAuthor;
            item.updatedBy = settings.defaultAuthor;
            const { content: _, ...metadata } = item as any;
            await this.adapter.save(this.collection, { ...metadata, id: item.id });
        } else {
            item.createdBy = settings.defaultAuthor;
            item.updatedBy = settings.defaultAuthor;
            item.fileSize = item.content.length;
            await this.adapter.save(this.collection, { ...item, id: item.id });
        }
        await this.saveSnapshot(item.id, item.content, item.updatedAt);
        return item;
    }

    override async update(id: EntityBase["id"], item: Note): Promise<Note> {
        await this.fillStub(item);
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        if (item.filePath && !item.filePath.startsWith(settings.directory!) && mode === "filesystem") {
            const result = await window.electronAPI.fs.writeFile(item.filePath, item.content);
            if (result.success) {
                item.lastSynced = new Date(result.lastModified);
                item.fileSize = result.fileSize;
                await this.saveSnapshot(id, item.content, new Date());
            }
            return item;
        }
        const existing = await this.getOne(id);
        if (!existing) {
            throw new Error(`Note ${id} not found`);
        }
        if (mode === "filesystem") {
            let filePath = existing.filePath;
            if (!filePath && (existing as any).content) {
                filePath = generateNotePath(settings.directory!, item.title);
                const uniquePath = await getUniqueFilePath(filePath, async (path) => {
                    const result = await window.electronAPI.fs.statFile(path);
                    return result.exists;
                });
                const writeResult = await window.electronAPI.fs.writeFile(
                    uniquePath,
                    (existing as any).content || item.content,
                );
                if (writeResult.success) {
                    filePath = uniquePath;
                    item.filePath = filePath;
                    item.lastSynced = new Date(writeResult.lastModified);
                }
            }
            if (existing.title !== item.title && filePath) {
                const newPath = generateNotePath(settings.directory!, item.title);
                if (newPath !== filePath) {
                    const moveResult = await window.electronAPI.fs.moveFile(filePath, newPath);
                    if (moveResult.success) {
                        filePath = moveResult.newPath;
                    } else {
                        console.warn(`Failed to rename file from ${filePath} to ${newPath}:`, moveResult.error);
                    }
                }
            }
            if (filePath) {
                const writeResult = await window.electronAPI.fs.writeFile(filePath, item.content);
                if (!writeResult.success) {
                    throw new Error(`Failed to update file: ${writeResult.error}`);
                }
                item.fileSize = writeResult.fileSize;
                item.lastSynced = new Date(writeResult.lastModified);
            }
            item.filePath = filePath;
            item.updatedAt = new Date();
            item.updatedBy = settings.defaultAuthor;
            const { content: _, ...metadata } = item as any;
            await this.adapter.save(this.collection, { ...metadata, id });
        } else {
            item.updatedBy = settings.defaultAuthor;
            item.updatedAt = new Date();
            item.fileSize = item.content.length;
            await this.adapter.save(this.collection, { ...item, id });
        }

        if (existing.content !== item.content) {
            await this.saveSnapshot(id, item.content, item.updatedAt);
        }
        return item;
    }

    override async getOne(id: EntityBase["id"]): Promise<Note | null> {
        const metadata = await this.adapter.get<Note>(this.collection, id);
        if (!metadata) {return null;}
        if ((metadata as any).deletedAt != null) {return null;}
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        if (mode === "filesystem" && metadata.filePath) {
            const readResult = await window.electronAPI.fs.readFile(metadata.filePath);
            if (readResult.success) {
                const fileModified = new Date(readResult.lastModified);
                if (metadata.lastSynced && new Date(metadata.lastSynced) < fileModified) {
                    metadata.updatedAt = fileModified;
                    metadata.fileSize = readResult.fileSize;
                    await this.adapter.save(this.collection, { ...metadata, id });
                }
                return Note.parse({ ...metadata, content: readResult.content });
            } else {
                console.warn(`File not found for note ${id}: ${metadata.filePath}`);
                console.warn("Error:", readResult.error);
                return null;
            }
        }
        return Note.parse({ ...metadata, content: metadata.content || "" });
    }

    /** Reads one workspace file and keeps its SQLite metadata row in sync. Returns null when it cannot be loaded. */
    private async loadWorkspaceFile(file: WorkspaceFile, metadata: Note | undefined): Promise<[string, Note] | null> {
        if (metadata?.deletedAt !== null && metadata?.deletedAt !== undefined) {return null;}

        let readResult: Awaited<ReturnType<typeof window.electronAPI.fs.readFile>>;
        try {
            readResult = await window.electronAPI.fs.readFile(file.path);
        } catch {
            return null;
        }
        if (!readResult.success || typeof readResult.content !== "string") {return null;}

        const fileModified = new Date(readResult.lastModified ?? Date.now());
        const lastModified = Number.isNaN(fileModified.getTime()) ? new Date() : fileModified;
        const fileSize =
            typeof readResult.fileSize === "number" ? readResult.fileSize : readResult.content.length;

        if (metadata) {
            const previousLastSynced = metadata.lastSynced ? new Date(metadata.lastSynced).getTime() : null;
            const metadataChanged =
                metadata.fileSize !== fileSize || previousLastSynced !== lastModified.getTime();
            const nextMetadata = {
                ...metadata,
                content: readResult.content,
                fileSize,
                lastSynced: lastModified,
            };
            if (previousLastSynced === null || lastModified.getTime() > previousLastSynced) {
                nextMetadata.updatedAt = lastModified;
            }

            const note = Note.parse(nextMetadata);
            if (metadataChanged) {
                const { content: _, ...persistedMetadata } = nextMetadata;
                try {
                    await this.adapter.save(this.collection, persistedMetadata);
                    await this.saveSnapshot(note.id, readResult.content, lastModified);
                } catch (error) {
                    console.error(`Failed to update workspace note metadata ${file.path}:`, error);
                }
            }
            return [file.path, note];
        }

        const note = Note.parse({
            title: getWorkspaceDocumentTitle(file.name),
            content: readResult.content,
            filePath: file.path,
            fileSize,
            createdAt: lastModified,
            updatedAt: lastModified,
            lastSynced: lastModified,
            noteType: isTaskNoteMarkdown(readResult.content) ? NoteType.task : NoteType.note,
        });
        try {
            await this.save(note);
            return [file.path, note];
        } catch (error) {
            console.error(`Failed to index workspace note ${file.path}:`, error);
            return null;
        }
    }

    private async readWorkspaceNotes(
        directory: string,
        existing: ReadonlyArray<Note>,
        onlyChanged = false,
    ): Promise<WorkspaceNotesResult> {
        let directoryResult: Awaited<ReturnType<typeof window.electronAPI.fs.readDirRecursive>>;
        try {
            directoryResult = onlyChanged
                ? await window.electronAPI.fs.readDirRecursive(directory, undefined, false, true)
                : await window.electronAPI.fs.readDirRecursive(directory);
        } catch (error) {
            console.error("Failed to list workspace notes:", error);
            return { complete: false, filePaths: new Set(), notes: new Map() };
        }

        if (!directoryResult.success) {
            if (directoryResult.error) {
                console.error("Failed to list workspace notes:", directoryResult.error);
            }
            return { complete: false, filePaths: new Set(), notes: new Map() };
        }

        const existingByPath = new Map<string, Note>();
        for (const note of existing) {
            if (note.filePath) {
                const key = canonicalImportPath(note.filePath);
                if (!existingByPath.has(key)) {existingByPath.set(key, note);}
            }
        }

        const workspaceFiles = directoryResult.files.flatMap((file: WorkspaceFile) =>
            isWorkspaceDocumentFile(file.path) ? [file] : [],
        );
        const filesToRead = onlyChanged
            ? workspaceFiles.filter((file) => hasFileChanged(file, existingByPath.get(canonicalImportPath(file.path))))
            : workspaceFiles;
        const loadedNotes = await mapConcurrent(filesToRead, WORKSPACE_READ_CONCURRENCY, (file) =>
            this.loadWorkspaceFile(file, existingByPath.get(canonicalImportPath(file.path))),
        );

        return {
            complete: true,
            filePaths: new Set(workspaceFiles.map((file) => canonicalImportPath(file.path))),
            notes: new Map(
                loadedNotes
                    .filter((entry): entry is [string, Note] => entry !== null)
                    .map(([filePath, note]) => [canonicalImportPath(filePath), note]),
            ),
        };
    }

    private async loadWorkspaceNotes(directory: string): Promise<WorkspaceNotesResult> {
        if (this.filesystemLoadPromise) {return this.filesystemLoadPromise;}

        // the rows are read inside the queue, because a scan that was ahead may have added some
        const loadPromise = this.enqueueScan(async () =>
            this.readWorkspaceNotes(directory, await this.adapter.getAll<Note>(this.collection)),
        );
        this.filesystemLoadPromise = loadPromise;
        try {
            return await loadPromise;
        } finally {
            if (this.filesystemLoadPromise === loadPromise) {
                this.filesystemLoadPromise = null;
            }
        }
    }

    /**
     * With `limit`, returns the most recently updated notes without scanning the workspace: the ordering comes from the
     * SQLite metadata (a SQL `LIMIT`), and only those few files are read. Templates are not included in that mode.
     */
    override async getAll(query?: { limit?: number }): Promise<Array<Note>> {
        if (query?.limit) {
            const recent = await this.getRecentNotes(query.limit);
            const hydrated = await mapConcurrent(recent, 8, (note) => this.getOne(note.id));
            return hydrated.filter((note): note is Note => note !== null);
        }
        let all = await this.adapter.getAll<Note>(this.collection);
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        const workspaceDirectory = mode === "filesystem" ? settings.directory : null;
        let workspaceScan: WorkspaceNotesResult = { complete: false, filePaths: new Set(), notes: new Map() };

        if (workspaceDirectory) {
            workspaceScan = await this.loadWorkspaceNotes(workspaceDirectory);
            all = await this.adapter.getAll<Note>(this.collection);
        }

        const notes = this.mergeWorkspaceNotes(all, workspaceDirectory, workspaceScan);
        return notes.toSorted((a, b) => +b.updatedAt - +a.updatedAt);
    }

    /** Joins the metadata rows with what a scan read, dropping deleted notes and files that are gone. */
    private mergeWorkspaceNotes(
        all: ReadonlyArray<Note>,
        workspaceDirectory: string | null,
        workspaceScan: WorkspaceNotesResult,
    ): Array<Note> {
        let filtered = all.filter((n) => n.deletedAt === null || n.deletedAt === undefined);
        if (workspaceDirectory) {
            filtered = filtered.filter(
                (note) => !note.filePath || isPathWithinImportRoot(workspaceDirectory, note.filePath),
            );
            if (workspaceScan.complete) {
                filtered = filtered.filter(
                    (n) =>
                        !n.filePath ||
                        !isWorkspaceDocumentFile(n.filePath) ||
                        workspaceScan.filePaths.has(canonicalImportPath(n.filePath)),
                );
            }
        }

        const workspaceNotes = workspaceScan.notes;
        const hydratedPaths = new Set<string>();
        const notes = filtered.map((metadata) => {
            const hydrated = metadata.filePath ? workspaceNotes.get(canonicalImportPath(metadata.filePath)) : undefined;
            if (hydrated && metadata.filePath) {hydratedPaths.add(canonicalImportPath(metadata.filePath));}
            return hydrated ?? Note.parse({ ...metadata, content: metadata.content || "" });
        });
        for (const [filePath, note] of workspaceNotes) {
            if (!hydratedPaths.has(canonicalImportPath(filePath))) {notes.push(note);}
        }

        return notes;
    }

    /**
     * Reads only the files that are new or changed, so a start does not read the whole workspace. Notes that live in
     * files come back as stubs. Without a folder workspace the content is in the database, and this is `getAll`.
     */
    async list(): Promise<Array<Note>> {
        const settings = SettingsService.load();
        const directory = getStorageMode(settings.directory) === "filesystem" ? settings.directory : null;
        if (!directory) {return this.getAll();}
        this.listPromise ??= this.enqueueScan(async () => {
            const existing = await this.adapter.getAll<Note>(this.collection);
            const scan = await this.readWorkspaceNotes(directory, existing, true);
            const all = await this.adapter.getAll<Note>(this.collection);
            return this.mergeWorkspaceNotes(all, directory, scan)
                .map((note) => (note.filePath ? toNoteStub(note) : note))
                .toSorted((a, b) => +b.updatedAt - +a.updatedAt);
        }).finally(() => {
            this.listPromise = null;
        });
        return this.listPromise;
    }

    /** Reads files that the list does not have yet, and returns their stubs. */
    private async indexFiles(files: ReadonlyArray<WorkspaceFile>): Promise<Array<Note>> {
        const rows = new Map<string, Note>();
        for (const row of await this.adapter.getAll<Note>(this.collection)) {
            if (row.filePath) {rows.set(canonicalImportPath(row.filePath), row);}
        }
        const results = await mapConcurrent([...files], WORKSPACE_READ_CONCURRENCY, (file) =>
            this.loadWorkspaceFile(file, rows.get(canonicalImportPath(file.path))),
        );
        return results.flatMap((entry) => (entry ? [toNoteStub(entry[1])] : []));
    }

    /**
     * Brings an already loaded notes list up to date after files were added or removed, reading only the files that
     * are new. Returns null when the workspace cannot be listed (callers keep what they have).
     */
    async syncWorkspaceDelta(known: ReadonlyArray<Note>): Promise<Array<Note> | null> {
        const settings = SettingsService.load();
        const directory = getStorageMode(settings.directory) === "filesystem" ? settings.directory : null;
        if (!directory) {return null;}
        let listing: Awaited<ReturnType<typeof window.electronAPI.fs.readDirRecursive>>;
        try {
            listing = await window.electronAPI.fs.readDirRecursive(directory);
        } catch (error) {
            console.error("Failed to list workspace notes:", error);
            return null;
        }
        if (!listing.success) {return null;}

        const files = listing.files.filter((file: WorkspaceFile) => isWorkspaceDocumentFile(file.path));
        const onDisk = new Set(files.map((file: WorkspaceFile) => canonicalImportPath(file.path)));
        const loaded = new Set<string>();
        for (const note of known) {
            if (note.filePath && isWorkspaceDocumentFile(note.filePath)) {loaded.add(canonicalImportPath(note.filePath));}
        }
        const added = files.filter((file: WorkspaceFile) => !loaded.has(canonicalImportPath(file.path)));

        const addedNotes = added.length === 0 ? [] : await this.enqueueScan(() => this.indexFiles(added));

        const kept = known.filter(
            (note) =>
                !note.filePath || !isWorkspaceDocumentFile(note.filePath) || onDisk.has(canonicalImportPath(note.filePath)),
        );
        return [...kept, ...addedNotes].toSorted((a, b) => +b.updatedAt - +a.updatedAt);
    }

    async getRecentNotes(limit?: number): Promise<Array<Note>> {
        const ipcLimit = Number.isFinite(limit) ? Math.min(10_000, Math.max(1, Math.trunc(limit!))) : 10_000;
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        const workspacePath = mode === "filesystem" && settings.directory ? settings.directory : null;
        const notes = await window.electronAPI.db.notes.getRecentNotes(ipcLimit, workspacePath);
        const parsed = notes.map((note) => toNoteStub(note));

        if (limit) {
            return parsed.slice(0, limit);
        }

        return parsed;
    }

    async getLatestQuicknote(): Promise<Note | null> {
        const metadata = await window.electronAPI.db.notes.getLatestQuicknote();
        if (!metadata) {return null;}

        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);

        if (mode === "filesystem" && metadata.filePath) {
            const readResult = await window.electronAPI.fs.readFile(metadata.filePath);
            if (readResult.success) {
                return Note.parse({ ...metadata, content: readResult.content });
            }
        }

        return Note.parse({ ...metadata, content: metadata.content || "" });
    }

    async getQuicknoteByDate(date: Date): Promise<Note | null> {
        // metadata is enough to find the day's note (the SQL list is already limited to this workspace and to notes
        // that are not deleted); only the match itself is read from disk, instead of every file in the workspace
        const metadata = findDailyQuickNote(await this.getRecentNotes(), date);
        if (!metadata) {return null;}
        const note = await this.getOne(metadata.id);
        if (!note) {
            throw new Error("The existing daily quick note could not be read. It was not changed.");
        }
        return note;
    }

    async getTemplates(): Promise<Array<Note>> {
        const metadataList = await window.electronAPI.db.notes.getTemplates();
        const notes = metadataList.map((metadata: any) => Note.parse(metadata));
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        if (mode === "filesystem") {
            return await Promise.all(
                notes.map(async (n) => {
                    if (n.filePath) {
                        const result = await window.electronAPI.fs.readFile(n.filePath);
                        if (result.success) {
                            n.content = result.content;
                        }
                    }
                    return n;
                }),
            );
        }

        return notes;
    }

    override async delete(id: EntityBase["id"]): Promise<boolean> {
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        if (mode === "filesystem") {
            const raw: any = await this.adapter.get(this.collection, id);
            if (raw?.filePath && settings.directory) {
                const basename = raw.filePath.split("/").pop() ?? `${id}.md`;
                const trashPath = `${settings.directory}/.trash/${id}-${basename}`;
                const moveResult = await window.electronAPI.fs.moveFile(raw.filePath, trashPath);
                if (moveResult.success) {
                    await window.electronAPI.db.notes.moveToTrash(
                        id,
                        trashPath,
                        raw.filePath,
                        new Date().toISOString(),
                    );
                } else {
                    // file couldn't be moved — soft-delete in place so the DB record is consistent
                    await window.electronAPI.db.notes.softDelete(id, new Date().toISOString());
                }
            } else {
                await window.electronAPI.db.notes.softDelete(id, new Date().toISOString());
            }
        } else {
            await window.electronAPI.db.notes.softDelete(id, new Date().toISOString());
        }
        await this.tabsRepository.deleteByNoteId(id);
        return true;
    }

    async hardDelete(id: EntityBase["id"]): Promise<boolean> {
        const note: any = await this.adapter.get(this.collection, id);
        if (!note) {
            return false;
        }
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        if (mode === "filesystem" && note.filePath) {
            try {
                const deleteResult = await window.electronAPI.fs.deleteFile(note.filePath);
                if (deleteResult.success) {
                    await window.electronAPI.db.notes.hardDelete(id);
                    return true;
                }
            } catch {
                // The row is intentionally retained so Empty Trash can retry it.
            }
            console.warn("Failed to permanently delete a note file; metadata was retained.");
            return false;
        }
        await window.electronAPI.db.notes.hardDelete(id);
        return true;
    }

    async restore(id: string): Promise<Note | null> {
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        if (mode === "filesystem") {
            const raw: any = await this.adapter.get(this.collection, id);
            if (raw?.filePath && raw?.originalFilePath) {
                const moveResult = await window.electronAPI.fs.moveFile(raw.filePath, raw.originalFilePath);
                if (!moveResult.success) {
                    const sourceCheck = await window.electronAPI.fs.statFile(raw.filePath);
                    if (!sourceCheck.exists) {
                        await window.electronAPI.db.notes.restoreFromTrash(id);
                    } else {
                        await window.electronAPI.db.notes.restore(id);
                    }
                } else {
                    await window.electronAPI.db.notes.restoreFromTrash(id);
                }
            } else {
                await window.electronAPI.db.notes.restore(id);
            }
        } else {
            await window.electronAPI.db.notes.restore(id);
        }
        const note = await this.getOne(id);
        if (note) {return note;}
        const refreshed: any = await this.adapter.get(this.collection, id);
        if (!refreshed || refreshed.deletedAt != null) {return null;}
        return Note.parse({ ...refreshed, content: "" });
    }

    async getTrashed(): Promise<Array<Note>> {
        const rows = await window.electronAPI.db.notes.getTrashed();
        return rows.map((r: any) => Note.parse({ ...r, content: "" }));
    }

    async emptyTrash(): Promise<NoteDeletionOutcome> {
        const trashed = await window.electronAPI.db.notes.getTrashed();
        const outcome = { deleted: 0, failed: 0 };
        for (const note of trashed) {
            outcome[(await this.hardDelete(note.id)) ? "deleted" : "failed"]++;
        }
        return outcome;
    }

    async purgeBefore(cutoff: Date): Promise<NoteDeletionOutcome> {
        const trashed = await window.electronAPI.db.notes.getTrashed();
        const outcome = { deleted: 0, failed: 0 };
        for (const note of trashed) {
            const deletedAt = (note as any).deletedAt;
            if (deletedAt && new Date(deletedAt) < cutoff) {
                outcome[(await this.hardDelete(note.id)) ? "deleted" : "failed"]++;
            }
        }
        return outcome;
    }

    async getHistory(noteId: string): Promise<Array<NoteSnapshot>> {
        const snapshots = await window.electronAPI.db.notes.getHistory(noteId);
        return snapshots
            .map((snapshot: any) => ({
                id: snapshot.id,
                noteId: snapshot.noteId,
                content: snapshot.content,
                createdAt: new Date(snapshot.createdAt),
            }))
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }

    async restoreSnapshot(noteId: string, snapshotId: string): Promise<Note | null> {
        const snapshot = (await this.getHistory(noteId)).find((item) => item.id === snapshotId);
        if (!snapshot) {return null;}
        await this.updateContent(noteId, snapshot.content);
        return this.getOne(noteId);
    }

    async updateContent(id: string, content: string): Promise<void> {
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        const existing = await this.getOne(id);

        if (!existing) {
            throw new Error(`Note ${id} not found`);
        }

        const updatedAt = new Date();
        const updatedBy = settings.defaultAuthor;

        if (mode === "filesystem" && existing.filePath) {
            const writeResult = await window.electronAPI.fs.writeFile(existing.filePath, content);
            if (!writeResult.success) {
                throw new Error(`Failed to update file: ${writeResult.error}`);
            }
            const fileSize = writeResult.fileSize;
            const lastSynced = new Date(writeResult.lastModified);
            const metadata = {
                ...existing,
                id,
                fileSize,
                lastSynced,
                updatedAt,
                updatedBy,
            };
            const { content: _content, ...persistedMetadata } = metadata;
            await this.adapter.save(this.collection, persistedMetadata);
            if (existing.content !== content) {
                await this.saveSnapshot(id, content, updatedAt);
            }
        } else {
            if (existing.filePath && (await window.electronAPI.app.isCliEditorFile(existing.filePath))) {
                const writeResult = await window.electronAPI.fs.writeFile(existing.filePath, content);
                if (!writeResult.success) {
                    throw new Error(`Failed to update external editor file: ${writeResult.error}`);
                }
            }
            await window.electronAPI.db.notes.updateContent(
                id,
                content,
                content.length,
                updatedAt.toISOString(),
                updatedBy,
            );
        }
    }

    async updateContentIfUnchanged(
        id: string,
        expected: { title: string; updatedAt: Date; content: string },
        content: string,
    ): Promise<Note | null> {
        const settings = SettingsService.load();
        const mode = getStorageMode(settings.directory);
        const existing = await this.getOne(id);
        if (
            !existing ||
            existing.title !== expected.title ||
            existing.updatedAt.getTime() !== expected.updatedAt.getTime() ||
            existing.content !== expected.content
        ) {
            return null;
        }

        const updatedAt = new Date();
        const updatedBy = settings.defaultAuthor;
        if (mode === "filesystem" && existing.filePath) {
            const writeResult = await window.electronAPI.fs.compareAndWriteFile(
                existing.filePath,
                expected.content,
                content,
            );
            if (!writeResult.success) {
                if (writeResult.stale) {return null;}
                throw new Error(`Failed to conditionally update file: ${writeResult.error ?? "Unknown error"}`);
            }
            const lastSynced = writeResult.lastModified ? new Date(writeResult.lastModified) : updatedAt;
            const metadata = {
                ...existing,
                id,
                fileSize: writeResult.fileSize ?? content.length,
                lastSynced,
                updatedAt,
                updatedBy,
            };
            Reflect.deleteProperty(metadata, "content");
            await this.adapter.save(this.collection, metadata);
            if (expected.content !== content) {await this.saveSnapshot(id, content, updatedAt);}
            return Note.parse({
                ...existing,
                content,
                fileSize: writeResult.fileSize ?? content.length,
                lastSynced,
                updatedAt,
                updatedBy,
            });
        }

        if (existing.filePath && (await window.electronAPI.app.isCliEditorFile(existing.filePath))) {
            const writeResult = await window.electronAPI.fs.compareAndWriteFile(
                existing.filePath,
                expected.content,
                content,
            );
            if (!writeResult.success) {
                if (writeResult.stale) {return null;}
                throw new Error(`Failed to conditionally update external editor file: ${writeResult.error}`);
            }

            const updatedAtIso = updatedAt.toISOString();
            const updated = await window.electronAPI.db.notes.updateContentIfUnchanged(
                id,
                {
                    title: expected.title,
                    updatedAt: expected.updatedAt.toISOString(),
                    content: expected.content,
                },
                content,
                updatedAtIso,
                updatedBy,
            );
            if (!updated) {
                const latest = await this.getOne(id);
                if (latest && latest.content !== content) {
                    const reconcileResult = await window.electronAPI.fs.compareAndWriteFile(
                        existing.filePath,
                        content,
                        latest.content,
                    );
                    if (!reconcileResult.success && !reconcileResult.stale) {
                        throw new Error(
                            `Failed to reconcile external editor file after a concurrent update: ${reconcileResult.error}`,
                        );
                    }
                }
                return null;
            }

            const lastSynced = writeResult.lastModified ? new Date(writeResult.lastModified) : updatedAt;
            return Note.parse({
                ...updated,
                filePath: existing.filePath,
                content,
                fileSize: writeResult.fileSize ?? content.length,
                lastSynced,
                updatedAt,
                updatedBy,
            });
        }

        const updated = await window.electronAPI.db.notes.updateContentIfUnchanged(
            id,
            {
                title: expected.title,
                updatedAt: expected.updatedAt.toISOString(),
                content: expected.content,
            },
            content,
            updatedAt.toISOString(),
            updatedBy,
        );
        return updated ? Note.parse({ ...updated, content }) : null;
    }
}
