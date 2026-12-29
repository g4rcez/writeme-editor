import { beforeEach, describe, expect, it, vi } from "vitest";
import { Note, NoteType } from "@/store/note";
import type { Tab } from "@/store/repositories/entities/tab";

const mocks = vi.hoisted(() => ({
    navigate: vi.fn(),
    openNote: vi.fn(),
    openBeside: vi.fn(),
    openToday: vi.fn(),
    available: vi.fn((_title: string) => true),
}));

vi.mock("../open-note", () => ({
    openNote: mocks.openNote,
    openNoteBeside: mocks.openBeside,
    openTodayNote: mocks.openToday,
}));
vi.mock("@/lib/mobile-commands", () => ({ isCommandTitleAvailable: mocks.available }));
vi.mock("@/store/global.store", () => ({
    globalDispatch: { setCreateNoteDialog: vi.fn(), addTerminalTab: vi.fn(), addAiChatTab: vi.fn() },
    globalState: () => ({ theme: "dark", note: null, notes: [], directory: null }),
    useGlobalStore: () => [{ tabs: [], activeTabId: null, terminalSessions: [] }, {}],
}));
vi.mock("@/store/ui.store", () => ({ uiDispatch: {} }));
vi.mock("@/lib/is-electron", () => ({ isElectron: vi.fn(() => true) }));

const { notesSource, rankNotes, scoreNote } = await import("./notes");
const { recentSource } = await import("./recent");
const { tabsSource } = await import("./tabs");
const { listCommands, commandsSource } = await import("./commands");
const { isListedNote } = await import("./note-items");

const DAY = 86_400_000;
const now = Date.UTC(2026, 5, 15);
const note = (title: string, extra: Partial<Note> = {}): Note =>
    Note.parse({ id: title.toLowerCase().replaceAll(" ", "-"), title, content: "body", ...extra });
const env = (overrides: Record<string, unknown> = {}) =>
    ({
        now,
        opens: {},
        notes: [],
        tabs: [],
        templates: [],
        noteGroups: [],
        directory: null,
        keyOverrides: {},
        chatTitles: new Map(),
        terminalSessions: [],
        floating: false,
        note: null,
        commandContext: { navigate: mocks.navigate, location: { pathname: "/", search: "" }, tabs: {} },
        ...overrides,
    }) as never;
const titles = (items: Array<{ title: string }>) => items.map((item) => item.title);

describe("notes source", () => {
    beforeEach(() => vi.clearAllMocks());

    it("lists no templates and no notes in the Trash", () => {
        const notes = [
            note("Plan"),
            note("A template", { noteType: NoteType.template }),
            note("Deleted", { deletedAt: new Date() } as never),
        ];

        expect(titles(notesSource.items("", env({ notes })))).toEqual(["Open today's note", "Plan"]);
        expect(isListedNote(notes[1]!)).toBe(false);
    });

    it("puts the notes opened most first when nothing is typed", () => {
        const notes = [note("Alpha"), note("Beta"), note("Gamma")];
        const opens = { gamma: { count: 5, last: now - DAY }, beta: { count: 1, last: now - 40 * DAY } };

        expect(titles(notesSource.items("", env({ notes, opens })).slice(1))).toEqual(["Gamma", "Beta", "Alpha"]);
    });

    it("matches the title, the tags and the folder, best match first", () => {
        const notes = [
            note("Weekly review", { tags: ["planning"] }),
            note("Plan the trip"),
            note("Other", { filePath: "/vault/plan/other.md" }),
            note("Unrelated"),
        ];

        const result = titles(notesSource.items("plan", env({ notes })));

        expect(result[0]).toBe("Plan the trip");
        expect(result).toEqual(expect.arrayContaining(["Weekly review", "Other"]));
        expect(result).not.toContain("Unrelated");
    });

    it("orders by sort: instead of by how well the text matches", () => {
        const notes = [
            note("Banana", { createdAt: new Date(now - 3 * DAY), updatedAt: new Date(now - DAY) }),
            note("Apple", { createdAt: new Date(now - 2 * DAY), updatedAt: new Date(now - 3 * DAY) }),
            note("Cherry", { createdAt: new Date(now - DAY), updatedAt: new Date(now - 2 * DAY) }),
        ];

        expect(titles(notesSource.items("sort:name", env({ notes })) as Array<{ title: string }>)).toEqual(["Apple", "Banana", "Cherry"]);
        expect(titles(notesSource.items("sort:created", env({ notes })) as Array<{ title: string }>)).toEqual(["Cherry", "Apple", "Banana"]);
        expect(titles(notesSource.items("sort:edited", env({ notes })) as Array<{ title: string }>)).toEqual(["Banana", "Cherry", "Apple"]);
        expect(titles(notesSource.items("sort:name an", env({ notes })) as Array<{ title: string }>)).toEqual(["Banana"]);
    });

    it("lets use break a tie between notes that match equally, but not outrank a better match", () => {
        const notes = [note("Plan b"), note("Plan a"), note("Elephant")];

        const tie = rankNotes(notes.slice(0, 2), "plan", { now, opens: { "plan-a": { count: 9, last: now } } });
        expect(tie.map((item) => item.title)).toEqual(["Plan a", "Plan b"]);

        const exact = rankNotes(notes, "plan", { now, opens: { elephant: { count: 50, last: now } } });
        expect(exact.map((item) => item.title)).not.toContain("Elephant");
    });

    it("applies filter words before matching", () => {
        const notes = [note("Plan one", { tags: ["work"] }), note("Plan two", { tags: ["home"] })];

        const lines = (query: string) => notesSource.items(query, env({ notes })).filter((item) => !item.header && item.id !== "save-view");
        expect(titles(lines("plan tag:work"))).toEqual(["Plan one"]);
        expect(titles(lines("tag:home"))).toEqual(["Plan two"]);
        expect(titles(lines("type:task"))).toEqual([]);
    });

    it("offers to save filters as a View, but not a search for text", () => {
        const notes = [note("Plan one", { tags: ["work"] })];

        expect(notesSource.items("tag:work", env({ notes }))[0]).toMatchObject({ id: "save-view", title: "Save these filters as a View…" });
        expect(notesSource.items("plan tag:work", env({ notes }))[0]).toMatchObject({ id: "save-view-blocked", header: true });
        expect(notesSource.items("nothing tag:work", env({ notes })).some((item) => item.header)).toBe(false);
        expect(notesSource.items("plan", env({ notes })).some((item) => item.id.startsWith("save-view"))).toBe(false);
        expect(notesSource.items("", env({ notes })).some((item) => item.id.startsWith("save-view"))).toBe(false);
    });

    it("offers today's note only to a search that could mean it", () => {
        const notes = [note("Plan")];

        expect(titles(notesSource.items("tod", env({ notes })))).toContain("Open today's note");
        expect(titles(notesSource.items("plan", env({ notes })))).not.toContain("Open today's note");
        expect(titles(notesSource.items("tag:work", env({ notes })))).not.toContain("Open today's note");
    });

    it("opens a note in place, or beside the one that is open", () => {
        const [item] = notesSource.items("plan", env({ notes: [note("Plan")] }));

        void item!.run({ split: false });
        void item!.run({ split: true });

        expect(mocks.openNote).toHaveBeenCalledWith("plan", mocks.navigate);
        expect(mocks.openBeside).toHaveBeenCalledWith("plan", mocks.navigate);
    });

    it("does not throw for odd input", () => {
        const notes = [note("Plan")];

        for (const query of ["(", "[", "\\", "tag:", "after:99", "   ", "📝", "a".repeat(5000)]) {
            expect(() => notesSource.items(query, env({ notes }))).not.toThrow();
        }
    });

    it("scores a note only when something matches", () => {
        expect(scoreNote(note("Plan"), "xyz")).toBeNull();
        expect(scoreNote(note("Plan"), "plan")).not.toBeNull();
    });
});

describe("recent source", () => {
    it("lists notes opened last first, then notes changed last", () => {
        const notes = [
            note("Old", { updatedAt: new Date(now - 30 * DAY) }),
            note("New", { updatedAt: new Date(now - DAY) }),
            note("Opened", { updatedAt: new Date(now - 60 * DAY) }),
        ];
        const opens = { opened: { count: 1, last: now - 1000 } };

        expect(titles(recentSource.items("", env({ notes, opens })))).toEqual(["Opened", "New", "Old"]);
    });

    it("filters and ranks when something is typed", () => {
        const notes = [note("Plan"), note("Other", { tags: ["x"] })];

        expect(titles(recentSource.items("plan", env({ notes })))).toEqual(["Plan"]);
        expect(titles(recentSource.items("tag:x", env({ notes })))).toEqual(["Other"]);
    });
});

describe("tabs source", () => {
    const tab = (noteId: string, order: number): Tab =>
        ({ id: `tab-${noteId}`, noteId, order, type: "note", project: "", scrollY: 0 }) as unknown as Tab;

    it("lists the open tabs in order with the titles of their notes", () => {
        const notes = [note("First"), note("Second")];
        const tabs = [tab("second", 1), tab("first", 0)];

        expect(titles(tabsSource.items("", env({ notes, tabs })))).toEqual(["First", "Second"]);
    });

    it("narrows by title and survives a tab whose note is gone", () => {
        const notes = [note("First")];
        const tabs = [tab("first", 0), tab("missing", 1)];

        expect(titles(tabsSource.items("fir", env({ notes, tabs })))).toEqual(["First"]);
        expect(titles(tabsSource.items("", env({ notes, tabs })))).toEqual(["First", "Untitled"]);
    });
});

describe("commands source", () => {
    it("lists commands of the registry with their keys, and groups and templates", () => {
        const items = listCommands(
            env({
                templates: [note("Standup", { noteType: NoteType.template })],
                noteGroups: [{ id: "g1", title: "Work" }],
            }),
        );

        expect(titles(items)).toEqual(expect.arrayContaining(["Open note", "Template: Standup", "Group: Work"]));
        expect(items.find((item) => item.title === "Open note")?.shortcut).toBeTruthy();
    });

    it("leaves out what this build or platform does not have", () => {
        mocks.available.mockImplementation((title: string) => title !== "Open note");

        expect(titles(listCommands(env()))).not.toContain("Open note");
        mocks.available.mockReturnValue(true);
    });

    it("uses the keys a user chose, and the first of several", () => {
        const items = listCommands(env({ keyOverrides: { "notes.find": { shortcuts: ["Mod+Shift+O"] } } }));

        expect(items.find((item) => item.id === "notes.find")?.shortcut).toMatch(/Shift.*O/u);
    });

    it("narrows by title", () => {
        const result = titles(commandsSource.items("recent", env()));

        expect(result[0]).toBe("Recent notes");
    });
});
