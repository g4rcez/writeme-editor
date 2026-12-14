import { beforeEach, describe, expect, it, vi } from "vitest";
import { isNoteStub, Note, toNoteStub } from "@/store/note";
import { SettingsService } from "@/store/settings";
import { NotesRepository } from "./notes.repository";

const get = vi.fn();
const getAll = vi.fn();
const save = vi.fn();
const saveSnapshot = vi.fn();
const readDirRecursive = vi.fn();
const readFile = vi.fn();
const writeFile = vi.fn();
const tabs = { deleteByNoteId: vi.fn() };

const modified = new Date("2026-01-01T00:00:00.000Z");
const later = new Date("2026-02-01T00:00:00.000Z");

const row = (id: string, name: string) =>
    Note.parse({
        id,
        title: name,
        filePath: `/notes/${name}.md`,
        fileSize: 10,
        lastSynced: modified,
        updatedAt: modified,
    });

const entry = (name: string, lastModified = modified, fileSize = 10) => ({
    name: `${name}.md`,
    path: `/notes/${name}.md`,
    relativePath: `${name}.md`,
    lastModified,
    fileSize,
});

let rows: Array<Note>;

beforeEach(() => {
    vi.clearAllMocks();
    rows = [row("same", "same"), row("changed", "changed")];
    vi.spyOn(SettingsService, "load").mockReturnValue({ directory: "/notes" } as never);
    getAll.mockImplementation(async () => rows);
    get.mockImplementation(async (_collection: string, id: string) => rows.find((note) => note.id === id) ?? null);
    save.mockImplementation(async (_collection: string, item: Note) => {
        rows = [...rows.filter((note) => note.id !== item.id), Note.parse(item)];
    });
    readFile.mockImplementation(async (path: string) => ({
        success: true,
        content: `# On disk: ${path}`,
        lastModified: modified,
        fileSize: 10,
    }));
    writeFile.mockResolvedValue({ success: true, fileSize: 10, lastModified: modified });
    Object.defineProperty(window, "process", { configurable: true, value: { type: "renderer" } });
    Object.defineProperty(window, "electronAPI", {
        configurable: true,
        value: {
            db: { get, getAll, save, notes: { saveSnapshot } },
            fs: { readDirRecursive, readFile, writeFile },
        },
    });
});

describe("Electron NotesRepository.list", () => {
    it("reads only the new and changed files, and returns every file note as a stub", async () => {
        readDirRecursive.mockResolvedValue({
            success: true,
            files: [entry("same"), entry("changed", later, 20), entry("added")],
        });
        readFile.mockResolvedValue({ success: true, content: "body", lastModified: later, fileSize: 20 });

        const notes = await new NotesRepository(tabs as never).list();

        expect(readFile.mock.calls.map(([path]) => String(path)).toSorted((a, b) => a.localeCompare(b))).toEqual(["/notes/added.md", "/notes/changed.md"]);
        expect(notes.map((note) => note.title).toSorted()).toEqual(["added", "changed", "same"]);
        expect(notes.every(isNoteStub)).toBe(true);
        expect(notes.every((note) => note.content === "")).toBe(true);
    });

    it("drops the notes whose files are gone, like getAll", async () => {
        readDirRecursive.mockResolvedValue({ success: true, files: [entry("same")] });

        const notes = await new NotesRepository(tabs as never).list();

        expect(notes.map((note) => note.id)).toEqual(["same"]);
        expect(readFile).not.toHaveBeenCalled();
    });

    it("indexes a new file once when a list and a full load run together", async () => {
        rows = [];
        readDirRecursive.mockResolvedValue({ success: true, files: [entry("added")] });
        const repository = new NotesRepository(tabs as never);

        await Promise.all([repository.list(), repository.getAll()]);

        expect(rows).toHaveLength(1);
    });
});

describe("saving a stub", () => {
    it.each(["save", "update"] as const)("%s keeps the content of the file", async (method) => {
        const stub = toNoteStub(row("same", "same"));
        stub.favorite = true;
        const repository = new NotesRepository(tabs as never);

        await (method === "save" ? repository.save(stub) : repository.update(stub.id, stub));

        for (const [, content] of writeFile.mock.calls) {expect(content).toBe("# On disk: /notes/same.md");}
        expect(saveSnapshot.mock.calls.every(([, content]) => content === "# On disk: /notes/same.md")).toBe(true);
        expect(save.mock.calls.at(-1)![1]).not.toHaveProperty("isStub");
        expect(isNoteStub(stub)).toBe(false);
    });

    it("keeps the content of a note that the database holds", async () => {
        vi.spyOn(SettingsService, "load").mockReturnValue({ directory: null } as never);
        rows = [Note.parse({ id: "db", title: "db", content: "kept" })];

        await new NotesRepository(tabs as never).update("db", toNoteStub(rows[0]!));

        expect(save.mock.calls.at(-1)![1]).toMatchObject({ content: "kept" });
    });

    it("changes nothing when the content cannot be read", async () => {
        readFile.mockResolvedValue({ success: false, error: "gone" });

        await expect(new NotesRepository(tabs as never).save(toNoteStub(row("same", "same")))).rejects.toThrow(
            "was not changed",
        );
        expect(writeFile).not.toHaveBeenCalled();
        expect(save).not.toHaveBeenCalled();
    });
});
