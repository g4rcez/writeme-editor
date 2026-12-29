import { beforeEach, describe, expect, it, vi } from "vitest";
import { Note, NoteType } from "@/store/note";
import { EMPTY_PICKER_DATA, type PickerData, type PickerItem } from "../types";

const mocks = vi.hoisted(() => ({
    navigate: vi.fn(),
    openNote: vi.fn(),
    openAtLine: vi.fn(),
    dispatch: {
        addNoteToGroup: vi.fn(async () => undefined),
        removeNoteFromGroup: vi.fn(async () => undefined),
        restoreNote: vi.fn(async () => undefined),
        emptyTrash: vi.fn(async () => undefined),
        deleteNote: vi.fn(async () => undefined),
        setCreateNoteDialog: vi.fn(),
        addAiChatTab: vi.fn(async () => undefined),
    },
    state: { notes: [] as Array<Note>, trashOutcome: { deleted: 2, failed: 0 }, directory: null as string | null },
    ui: { setConfirm: vi.fn(), clearConfirm: vi.fn(), setPrompt: vi.fn(), setError: vi.fn() },
    notify: vi.fn(),
    reload: vi.fn(),
    ai: true,
    createChat: vi.fn(async () => ({ id: "new-chat-id" })),
}));

vi.mock("../open-note", () => ({ openNote: mocks.openNote, openNoteAtLine: mocks.openAtLine, openNoteBeside: vi.fn(), openTodayNote: vi.fn() }));
vi.mock("@/store/global.store", () => ({ globalDispatch: mocks.dispatch, globalState: () => mocks.state }));
vi.mock("@/store/ui.store", () => ({ uiDispatch: mocks.ui }));
vi.mock("./notify", () => ({ notifyDone: mocks.notify, reportFailure: vi.fn() }));
vi.mock("../picker-store", () => ({ pickerDispatch: { reload: mocks.reload } }));
vi.mock("@/lib/platform", () => ({ supportsAI: () => mocks.ai }));
vi.mock("@/app/ai/create-ai-chat", () => ({ createWorkspaceAiChat: mocks.createChat }));
vi.mock("@/lib/note-connections", () => ({
    collectNoteConnections: vi.fn(),
    createMissingNote: vi.fn(async () => undefined),
    linkMention: vi.fn(async () => undefined),
}));

const { headingsSource } = await import("./headings");
const { tagsSource } = await import("./tags");
const { favoritesSource } = await import("./favorites");
const { groupsSource } = await import("./groups");
const { viewsSource } = await import("./views");
const { templatesSource } = await import("./templates");
const { readLaterSource } = await import("./read-later");
const { chatsSource } = await import("./chats");
const { trashSource } = await import("./trash");
const { linksSource } = await import("./links");
const connections = await import("@/lib/note-connections");

const note = (title: string, extra: Partial<Note> = {}): Note => Note.parse({ id: title.toLowerCase().replaceAll(" ", "-"), title, content: "body", ...extra });
const env = (overrides: Record<string, unknown> = {}, data: Partial<PickerData> = {}) =>
    ({
        now: 0,
        notes: [],
        note: null,
        directory: null,
        templates: [],
        noteGroups: [],
        noteGroupMembers: [],
        scope: null,
        data: { ...EMPTY_PICKER_DATA, loaded: true, ...data },
        commandContext: { navigate: mocks.navigate },
        ...overrides,
    }) as never;
const titles = (items: Array<PickerItem>) => items.map((item) => item.title);
const action = (item: PickerItem, id: string) => item.actions!.find((candidate) => candidate.id === id)!;

describe("lists", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.ai = true;
        mocks.state = { notes: [], trashOutcome: { deleted: 2, failed: 0 }, directory: null };
    });

    describe("headings", () => {
        const open = note("Open note", { content: "# One\ntext\n## Two **bold**\n```\n# not\n```" });

        it("lists the headings of the open note with their line, and previews them without opening the note", () => {
            const items = headingsSource.items("", env({ note: open }));

            expect(items.map((item) => [item.title, item.tag, item.previewLine, item.indent])).toEqual([
                ["One", "H1", 1, 0],
                ["Two bold", "H2", 3, 1],
            ]);
            expect(items[0]!.note).toBe(open);
        });

        it("goes to the line and selects the heading text, in either mode", () => {
            const [, two] = headingsSource.items("", env({ note: open }));

            void two!.run({ split: false });

            expect(mocks.openAtLine).toHaveBeenCalledWith(
                expect.objectContaining({ noteId: "open-note", line: 3, lineText: "## Two **bold**", start: 3 }),
                mocks.navigate,
                { split: false },
            );
        });

        it("narrows by what is typed, and says what to do without a note", () => {
            expect(titles(headingsSource.items("tw", env({ note: open })))).toEqual(["Two bold"]);
            expect(headingsSource.items("", env())).toEqual([]);
            expect(headingsSource.empty!("", env())).toMatch(/Open a note/u);
            expect(headingsSource.empty!("", env({ note: note("Plain") }))).toMatch(/no headings/u);
        });
    });

    describe("tags", () => {
        const data = { tags: [{ tag: "work", noteIds: ["a", "b"] }, { tag: "idea", noteIds: ["c"] }] };

        it("lists the tags with their counts, which open a list of their notes", () => {
            const items = tagsSource.items("", env({}, data));

            expect(items.map((item) => [item.title, item.tag])).toEqual([["#work", "2"], ["#idea", "1"]]);
            expect(items[0]!.enter).toEqual({ kind: "tag", id: "work", label: "#work" });
        });

        it("opens the tag page from an action and from the item", () => {
            const [work] = tagsSource.items("", env({}, data));

            action(work!, "page").run();
            void work!.run({ split: false });

            expect(mocks.navigate).toHaveBeenNthCalledWith(1, "/tags/work");
            expect(mocks.navigate).toHaveBeenNthCalledWith(2, "/tags/work");
        });

        it("lists the notes of the tag it is inside of, leaving out templates and notes in the Trash", () => {
            const notes = [note("A", { id: "a" } as never), note("B", { id: "b", deletedAt: new Date() } as never), note("C", { id: "c" } as never)];

            const items = tagsSource.items("", env({ notes, scope: { kind: "tag", id: "work", label: "#work" } }, data));

            expect(titles(items)).toEqual(["A"]);
        });

        it("says when it is loading and when there are no tags", () => {
            expect(tagsSource.empty!("", env({}, { loaded: false }))).toMatch(/Loading/u);
            expect(tagsSource.empty!("", env())).toMatch(/No tags yet/u);
        });
    });

    describe("favorites", () => {
        it("lists favorite notes, newest first", () => {
            const notes = [
                note("Old", { favorite: true, updatedAt: new Date(2026, 0, 1) } as never),
                note("New", { favorite: true, updatedAt: new Date(2026, 5, 1) } as never),
                note("Plain"),
                note("Trashed", { favorite: true, deletedAt: new Date() } as never),
            ];

            expect(titles(favoritesSource.items("", env({ notes })))).toEqual(["New", "Old"]);
        });
    });

    describe("groups", () => {
        const groups = [{ id: "g1", title: "Work", description: "Things" }, { id: "g2", title: "Home", description: null }];
        const members = [
            { groupId: "g1", noteId: "b", order: 1 },
            { groupId: "g1", noteId: "a", order: 0 },
            { groupId: "g2", noteId: "c", order: 0 },
        ];

        it("lists groups with their number of notes, which open a list of the notes", () => {
            const items = groupsSource.items("", env({ noteGroups: groups, noteGroupMembers: members }));

            expect(items.map((item) => [item.title, item.tag])).toEqual([["Work", "2"], ["Home", "1"]]);
            expect(items[0]!.enter).toEqual({ kind: "group", id: "g1", label: "Work" });
        });

        it("opens the group page, and adds the open note to a group", async () => {
            const [work] = groupsSource.items("", env({ noteGroups: groups, noteGroupMembers: members, note: note("Current") }));

            action(work!, "page").run();
            await action(work!, "add").run();

            expect(mocks.navigate).toHaveBeenCalledWith("/groups/g1");
            expect(mocks.dispatch.addNoteToGroup).toHaveBeenCalledWith("g1", "current");
            expect(mocks.notify).toHaveBeenCalledWith("Added to Work.");
        });

        it("has no way to add a note when none is open", () => {
            const [work] = groupsSource.items("", env({ noteGroups: groups, noteGroupMembers: members }));

            expect(work!.actions!.map((candidate) => candidate.id)).toEqual(["page"]);
        });

        it("lists the notes of the group in their order, and removes one from it", async () => {
            const notes = [note("A", { id: "a" } as never), note("B", { id: "b" } as never)];
            const items = groupsSource.items("", env({ notes, noteGroups: groups, noteGroupMembers: members, scope: { kind: "group", id: "g1", label: "Work" } }));

            expect(titles(items)).toEqual(["A", "B"]);
            await action(items[0]!, "remove").run();
            expect(mocks.dispatch.removeNoteFromGroup).toHaveBeenCalledWith("g1", "a");
        });
    });

    it("lists the Views, which open their page", () => {
        const [view] = viewsSource.items("", env({}, { views: [{ id: "v1", title: "Open tasks", query: "WHERE x", viewType: "table" }] as never }));

        void view!.run({ split: false });

        expect(view!.title).toBe("Open tasks");
        expect(mocks.navigate).toHaveBeenCalledWith("/views/v1");
    });

    describe("templates", () => {
        const templates = [note("Standup", { noteType: NoteType.template })];

        it("creates a note from a template after the picker has closed", () => {
            vi.useFakeTimers();
            const [standup] = templatesSource.items("", env({ templates }));

            void standup!.run({ split: false });
            expect(mocks.dispatch.setCreateNoteDialog).not.toHaveBeenCalled();
            vi.advanceTimersByTime(60);

            expect(mocks.dispatch.setCreateNoteDialog).toHaveBeenCalledWith({ isOpen: true, type: "note", templateId: "standup" });
            vi.useRealTimers();
        });

        it("edits a template, and deletes it only after a confirmation", async () => {
            const [standup] = templatesSource.items("", env({ templates }));

            action(standup!, "edit").run();
            action(standup!, "delete").run();
            expect(mocks.navigate).toHaveBeenCalledWith("/templates/standup");
            expect(mocks.dispatch.deleteNote).not.toHaveBeenCalled();

            mocks.ui.setConfirm.mock.calls[0]![0].onConfirm();
            await vi.waitFor(() => expect(mocks.dispatch.deleteNote).toHaveBeenCalledWith("standup"));
            await vi.waitFor(() => expect(mocks.reload).toHaveBeenCalled());
        });
    });

    describe("read it later", () => {
        it("lists what was saved, newest first, and opens the original page of one with a safe address", () => {
            const open = vi.spyOn(window, "open").mockImplementation(() => null);
            const notes = [
                note("Old read", { noteType: NoteType["read-it-later"], url: "https://example.com/a", createdAt: new Date(2026, 0, 1) } as never),
                note("New read", { noteType: NoteType["read-it-later"], url: "javascript:alert(1)", createdAt: new Date(2026, 5, 1) } as never),
                note("Plain"),
            ];

            const items = readLaterSource.items("", env({ notes }));

            expect(titles(items)).toEqual(["New read", "Old read"]);
            expect(items[0]!.actions).toEqual([]);
            action(items[1]!, "original").run();
            expect(open).toHaveBeenCalledWith("https://example.com/a", "_blank", "noopener,noreferrer");
            open.mockRestore();
        });
    });

    describe("chats", () => {
        const chats = [
            { id: "c1", title: "Old", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-02T00:00:00Z" },
            { id: "c2", title: " ", createdAt: "2026-03-01T00:00:00Z" },
        ];

        it("starts with a new chat, then the chats, newest first", () => {
            expect(titles(chatsSource.items("", env({}, { chats: chats as never })))).toEqual(["New chat", "New Chat", "Old"]);
        });

        it("opens a chat in a tab, and starts one", async () => {
            const items = chatsSource.items("", env({}, { chats: chats as never }));

            await items[2]!.run({ split: false });
            await items[0]!.run({ split: false });

            expect(mocks.dispatch.addAiChatTab).toHaveBeenCalledWith("c1");
            expect(mocks.navigate).toHaveBeenCalledWith("/chat?chatId=c1");
            expect(mocks.navigate).toHaveBeenCalledWith("/chat?chatId=new-chat-id");
        });

        it("lists nothing where AI is not available", () => {
            mocks.ai = false;

            expect(chatsSource.items("", env({}, { chats: chats as never }))).toEqual([]);
            expect(chatsSource.empty!("", env())).toMatch(/not available/u);
        });
    });

    describe("trash", () => {
        const trashed = [note("Gone one", { id: "g1" } as never), note("Gone two", { id: "g2" } as never)];

        it("lists the notes in the Trash, which stay on screen as they are restored, with an item to empty it", async () => {
            mocks.state.notes = [note("Gone one", { id: "g1" } as never)];
            const items = trashSource.items("", env({}, { trashed }));

            expect(titles(items)).toEqual(["Gone one", "Gone two", "Empty the Trash…"]);
            expect(items.every((item) => item.keepOpen)).toBe(true);

            await items[0]!.run({ split: false });

            expect(mocks.dispatch.restoreNote).toHaveBeenCalledWith("g1");
            expect(mocks.notify).toHaveBeenCalledWith('"Gone one" restored.');
            expect(mocks.reload).toHaveBeenCalled();
        });

        it("says when a restore did not work", async () => {
            const [first] = trashSource.items("", env({}, { trashed }));

            await first!.run({ split: false });

            expect(mocks.notify).toHaveBeenCalledWith('Could not restore "Gone one".', "danger");
        });

        it("empties the Trash only after a confirmation that says how many notes go", async () => {
            const items = trashSource.items("", env({}, { trashed }));

            void items.at(-1)!.run({ split: false });
            expect(mocks.dispatch.emptyTrash).not.toHaveBeenCalled();
            expect(mocks.ui.setConfirm.mock.calls[0]![0].message).toContain("All 2 notes");
            mocks.ui.setConfirm.mock.calls[0]![0].onConfirm();

            await vi.waitFor(() => expect(mocks.notify).toHaveBeenCalledWith("2 deleted, 0 failed.", "success"));
        });

        it("offers no way to empty an empty Trash, nor while searching", () => {
            expect(trashSource.items("", env({}, { trashed: [] }))).toEqual([]);
            expect(titles(trashSource.items("two", env({}, { trashed })))).toEqual(["Gone two"]);
        });
    });

    describe("links", () => {
        const open = note("Open note");
        const target = note("Target");

        it("groups the connections of the open note under titles, and previews the other note", () => {
            vi.mocked(connections.collectNoteConnections).mockReturnValue({
                waitingForContents: false,
                items: [
                    { kind: "outgoing", note: target, references: 2 },
                    { kind: "incoming", note: note("Source"), excerpt: "mentions it" },
                    { kind: "unresolved", reference: { kind: "wiki", raw: "[[Missing]]", target: "Missing", label: "Missing", from: 0, to: 11 }, candidates: [] },
                ] as never,
            });

            const items = linksSource.items("", env({ note: open }));

            expect(items.map((item) => [item.header ? "header" : "item", item.title])).toEqual([
                ["header", "Links from this note"],
                ["item", "Target"],
                ["header", "Links to this note"],
                ["item", "Source"],
                ["header", "Unresolved references"],
                ["item", "[[Missing]]"],
            ]);
            expect(items[1]).toMatchObject({ tag: "Link ×2", note: target });
        });

        it("creates the missing note from an unresolved reference, and a mention becomes a link", async () => {
            const mention = { source: note("Source"), text: "Open note", from: 1, to: 10, excerpt: "see Open note", candidates: [] };
            vi.mocked(connections.collectNoteConnections).mockReturnValue({
                waitingForContents: false,
                items: [
                    { kind: "unresolved", reference: { kind: "wiki", raw: "[[Missing]]", target: "Missing", label: "Missing", from: 0, to: 11 }, candidates: [] },
                    { kind: "mention", mention },
                ] as never,
            });
            const items = linksSource.items("", env({ note: open })).filter((item) => !item.header);

            await action(items[0]!, "create").run();
            await action(items[1]!, "link").run();

            expect(connections.createMissingNote).toHaveBeenCalledWith(open, expect.objectContaining({ raw: "[[Missing]]" }));
            expect(connections.linkMention).toHaveBeenCalledWith(mention, open);
            expect(mocks.notify).toHaveBeenCalledWith("Note created.");
            expect(mocks.notify).toHaveBeenCalledWith("Link added.");
        });

        it("says what is going on without a note and while the notes are being read", () => {
            expect(linksSource.items("", env())).toEqual([]);
            expect(linksSource.empty!("", env())).toMatch(/Open a note/u);
            expect(linksSource.empty!("", env({ note: open }, { contentsReady: false }))).toMatch(/Reading/u);
            expect(linksSource.empty!("", env({ note: open }))).toMatch(/no links/u);
        });
    });
});
