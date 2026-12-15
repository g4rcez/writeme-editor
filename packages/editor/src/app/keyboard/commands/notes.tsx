import { editorGlobalRef } from "@/app/editor-global-ref";
import { addFrontmatterToCurrentEditor } from "@/app/frontmatter";
import { notificationRef } from "@/app/notification-ref";
import { saveNoteTitle } from "@/app/note-title";
import { getEditorMarkdown } from "@/lib/editor-storage";
import { utf8ToBase64 } from "@/lib/encoding";
import { isElectron } from "@/lib/is-electron";
import { isMobile } from "@/lib/platform";
import { openTodayNote } from "@/app/picker/open-note";
import { printDocument } from "@/lib/print-document";
import { requestNotePageAction } from "@/lib/note-page-actions";
import { globalDispatch, globalState } from "@/store/global.store";
import { SettingsService } from "@/store/settings";
import type { NoteCreationType } from "@/store/global.store";
import { Note } from "@/store/note";
import { repositories } from "@/store/repositories";
import { uiDispatch } from "@/store/ui.store";
import type { AppCommand } from "../command-types";

const hasNote = (): boolean => globalState().note !== null;

function createCommand(
    id: string,
    title: string,
    description: string,
    type: NoteCreationType,
    extra: Partial<AppCommand> = {},
): AppCommand {
    return {
        id,
        title,
        description,
        group: "Notes",
        afterPaletteCloses: true,
        run: () => globalDispatch.setCreateNoteDialog({ isOpen: true, type }),
        ...extra,
    };
}

async function addCurrentNoteToFavorites(): Promise<void> {
    const state = globalState();
    const note = state.note;
    if (!note) {return;}
    const updatedNote = Note.parse({ ...note, favorite: true });
    try {
        await repositories.notes.update(updatedNote.id, updatedNote);
        const notes = state.notes.some((item) => item.id === updatedNote.id)
            ? state.notes.map((item) => (item.id === updatedNote.id ? updatedNote : item))
            : state.notes.concat(updatedNote);
        globalDispatch.setNote(updatedNote);
        globalDispatch.notes(notes);
        notificationRef.current?.(<span>Added {updatedNote.title} to favorites</span>, {
            theme: "success",
            closable: true,
            timeout: 3000,
        });
    } catch (error) {
        uiDispatch.setError(error instanceof Error ? error.message : "Failed to add note to favorites");
    }
}

function shareCurrentNote(): void {
    const editor = editorGlobalRef.current;
    const content = editor ? getEditorMarkdown(editor) : (globalState().note?.content ?? "");
    const encoded = utf8ToBase64(content);
    const url = isElectron()
        ? `${window.location.origin}/#/share?q=${encoded}`
        : `${window.location.origin}/share?q=${encoded}`;
    void navigator.clipboard.writeText(url);
}

export const NOTE_COMMANDS: ReadonlyArray<AppCommand> = [
    {
        id: "note.mode",
        title: "Switch editor mode",
        description: "Switch the open note between the formatted editor and its Markdown source.",
        group: "Notes",
        sequence: "m m",
        when: hasNote,
        run: () => requestNotePageAction("toggle-editor-mode"),
    },
    {
        id: "note.mode.markdown",
        title: "Edit as Markdown",
        description: "Show the Markdown source of the open note.",
        group: "Notes",
        when: hasNote,
        run: () => requestNotePageAction("editor-mode-markdown"),
    },
    {
        id: "note.mode.formatted",
        title: "Edit as formatted text",
        description: "Show the open note as formatted text.",
        group: "Notes",
        when: hasNote,
        run: () => requestNotePageAction("editor-mode-formatted"),
    },
    {
        id: "note.history",
        title: "Note history",
        description: "See earlier versions of the open note and restore one.",
        group: "Notes",
        sequence: "m h",
        when: hasNote,
        run: () => requestNotePageAction("open-history"),
    },
    {
        id: "note.vim",
        title: "Toggle Vim mode",
        description: "Turn Vim keys in the editor on or off.",
        group: "Notes",
        run: async () => {
            await SettingsService.save({ vimMode: !SettingsService.load().vimMode });
        },
    },
    {
        id: "splits.right",
        title: "Split right",
        description: "Open the note again in a split on the right. The new split is the active one.",
        group: "Splits",
        sequence: "w v",
        when: hasNote,
        run: () => requestNotePageAction("split-right"),
    },
    {
        id: "splits.down",
        title: "Split down",
        description: "Open the note again in a split below.",
        group: "Splits",
        sequence: "w s",
        when: hasNote,
        run: () => requestNotePageAction("split-down"),
    },
    ...(["left", "right", "up", "down"] as const).map(
        (direction): AppCommand => ({
            id: `splits.focus-${direction}`,
            title: `Focus the split on the ${direction}`,
            description: `Move to the split that lies to the ${direction} on the screen.`,
            group: "Splits",
            sequence: `w Arrow${direction[0]!.toUpperCase()}${direction.slice(1)}`,
            when: hasNote,
            run: () => requestNotePageAction(`split-focus-${direction}`),
        }),
    ),
    {
        id: "splits.grow",
        title: "Make the split bigger",
        description: "Give the active split more of the space.",
        group: "Splits",
        sequence: "w +",
        when: hasNote,
        run: () => requestNotePageAction("split-grow"),
    },
    {
        id: "splits.shrink",
        title: "Make the split smaller",
        description: "Give the active split less of the space.",
        group: "Splits",
        sequence: "w -",
        when: hasNote,
        run: () => requestNotePageAction("split-shrink"),
    },
    {
        id: "splits.equal",
        title: "Make the splits equal",
        description: "Give every split the same size.",
        group: "Splits",
        sequence: "w =",
        when: hasNote,
        run: () => requestNotePageAction("split-equal"),
    },
    {
        id: "splits.close",
        title: "Close split",
        description: "Close the active split. The last split goes back to a single editor.",
        group: "Splits",
        sequence: "w q",
        when: hasNote,
        run: () => requestNotePageAction("split-close"),
    },
    {
        id: "note.info",
        title: "Note info",
        description: "Show the properties and tags of the open note.",
        group: "Notes",
        sequence: "m i",
        when: () => globalState().note !== null,
        run: () => globalDispatch.setNoteInfoDialog(true),
    },
    {
        id: "notes.open-today",
        title: "Open today's note",
        description: "Open the quick note of today, or create it.",
        group: "Notes",
        sequence: "g d",
        run: ({ navigate }) => openTodayNote(navigate),
    },
    createCommand("note.new", "New note", "Create a blank note.", "note", {
        shortcuts: ["Mod+N"],
        sequence: "n n",
    }),
    createCommand("note.new-meeting", "New meeting note", "Create a meeting note.", "meeting-note", {
        sequence: "n m",
    }),
    createCommand("note.new-task-board", "New task board", "Create a task board.", "task", {
        sequence: "n t",
        afterPaletteCloses: false,
    }),
    createCommand("note.new-handwritten", "New handwritten note", "Create a handwritten note.", "freehand", {
        sequence: "n h",
    }),
    createCommand("note.import-pdf", "Import PDF", "Create a note from a PDF file.", "pdf", { afterPaletteCloses: false }),
    createCommand("note.new-excalidraw", "New excalidraw", "Create a drawing.", "excalidraw", {
        sequence: "n e",
    }),
    createCommand("note.new-quick", "Quick note", "Open a new quick note.", "quick", {
        sequence: "n q",
        displayShortcut: "mod+alt+n",
        run: () => {
            if (isElectron()) {
                window.electronAPI.app.openQuickNote();
            } else {
                globalDispatch.setCreateNoteDialog({ isOpen: true, type: "quick" });
            }
        },
    }),
    {
        id: "window.floating-editor",
        title: "Floating editor",
        description: "Open the floating editor.",
        group: "Notes",
        displayShortcut: "mod+alt+p",
        available: isElectron,
        run: () => void window.electronAPI.app.openFloatingEditor(),
    },
    {
        id: "note.new-read-it-later",
        title: 'New "read it later" note',
        description: "Save a web page to read later.",
        group: "Notes",
        sequence: "n r",
        afterPaletteCloses: true,
        run: () => globalDispatch.readItLaterDialog(true),
    },
    {
        id: "note.add-frontmatter",
        title: "Add frontmatter",
        description: "Insert or open frontmatter in the current note.",
        group: "Notes",
        sequence: "m y",
        when: hasNote,
        run: () => addFrontmatterToCurrentEditor(),
    },
    {
        id: "note.rename",
        title: "Rename current note",
        description: "Rename the current note.",
        group: "Notes",
        sequence: "m r",
        when: hasNote,
        run: () => {
            const note = globalState().note;
            if (!note) {return;}
            uiDispatch.setPrompt({
                open: true,
                title: "Rename note",
                initialValue: note.title,
                placeholder: "Note title",
                onConfirm: (title) => {
                    void saveNoteTitle(note, title, globalDispatch);
                },
            });
        },
    },
    {
        id: "note.import-gist",
        title: "Import GitHub Gist",
        description: "Create a note from a GitHub Gist.",
        group: "Notes",
        run: ({ navigate }) => navigate("/gist"),
    },
    {
        id: "note.add-favorite",
        title: "Add current note as favorite",
        description: "Add the current note to the favorites.",
        group: "Notes",
        sequence: "m f",
        when: () => {
            const note = globalState().note;
            return note !== null && !note.favorite;
        },
        run: addCurrentNoteToFavorites,
    },
    {
        id: "note.share",
        title: "Share content",
        description: "Copy a link that holds the content of the current note.",
        group: "Notes",
        sequence: "m s",
        run: shareCurrentNote,
    },
    {
        id: "note.print",
        title: "Print/Export current note",
        description: "Open print or export for the active note.",
        group: "Notes",
        sequence: "m p",
        shortcuts: ["Mod+P"],
        // The key stays with the browser, unless the current page is a note.
        hotkey: { preventDefault: false },
        when: hasNote,
        run: ({ location }, event) => {
            const note = globalState().note;
            if (event) {
                if (isMobile() || !note || !location.pathname.startsWith("/note/")) {return;}
                event.preventDefault();
                printDocument({ title: note.title });
                return;
            }
            window.requestAnimationFrame(() => printDocument({ title: globalState().note?.title }));
        },
    },
    {
        id: "note.inspect-json",
        title: "Inspect Json",
        description: "Inspect JSON in a dialog.",
        group: "Notes",
        afterPaletteCloses: true,
        run: () => globalDispatch.setInspectJsonDialog(true),
    },
    {
        id: "tasks.view",
        title: "View Tasks",
        description: "Open the tasks of the current note.",
        group: "Notes",
        when: () => editorGlobalRef.current !== null,
        run: () => uiDispatch.openTasksDialog(),
    },
];
