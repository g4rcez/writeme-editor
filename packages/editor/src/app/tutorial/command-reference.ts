import type { AppSettings } from "@/store/settings";
import { TEXT_COMMAND_REFERENCE } from "@/app/commands/commands";
import { SLASH_COMMAND_REFERENCE } from "@/app/extensions/slash-command";
import {
    DEFAULT_SEQUENCE_CHORD,
    effectiveSequence,
    effectiveShortcuts,
    type KeyOverrides,
} from "@/app/keyboard/key-bindings";
import { ALL_COMMANDS } from "@/app/keyboard/registry";

type CommandReferenceCategory = "Keyboard" | "Text command" | "Slash command";

export type CommandReferenceItem = {
    trigger: string;
    description: string;
    category: CommandReferenceCategory;
    context: string;
};

type CommandReferenceOptions = {
    isDesktopApp: boolean;
    settings: Pick<AppSettings, "quickNoteShortcut" | "mathNoteShortcut" | "floatingEditorShortcut"> &
        Partial<Pick<AppSettings, "sequenceChord" | "keyOverrides">>;
};

const keyboard = (trigger: string, description: string, context = "App"): CommandReferenceItem => ({
    trigger,
    description,
    category: "Keyboard",
    context,
});

/** Commands whose keys are listed by hand below, because they depend on the window or the platform. */
const HAND_LISTED_COMMANDS = new Set(["files.browse", "files.open", "notes.find"]);

const COMMAND_CONTEXTS: Record<string, string> = {
    "view.find-in-note": "Note editor",
    "note.print": "Note editor",
};

const commandShortcuts = (overrides: KeyOverrides, chord: string): Array<CommandReferenceItem> =>
    ALL_COMMANDS.filter((command) => !command.id.startsWith("tabs.go-") && !HAND_LISTED_COMMANDS.has(command.id)).flatMap(
        (command) => {
            const sequence = effectiveSequence(command, overrides);
            return [
                ...effectiveShortcuts(command, overrides).map((trigger) =>
                    keyboard(trigger, command.description, COMMAND_CONTEXTS[command.id]),
                ),
                ...(sequence ? [keyboard(`${chord} ${sequence}`, command.description, "Key sequence")] : []),
            ];
        },
    );

const APP_KEYBOARD_SHORTCUTS: Array<CommandReferenceItem> = [
    keyboard("Mod+K", "Open the command palette.", "Floating editor"),
    keyboard("Mod+K", "Open or close note search.", "Note search"),
    keyboard("Mod+-", "Zoom out.", "PDF, Excalidraw and handwritten canvas"),
    keyboard("Mod+=", "Zoom in.", "PDF, Excalidraw and handwritten canvas"),
    keyboard("Mod+0", "Reset zoom to 100%.", "PDF, Excalidraw and handwritten canvas"),
    keyboard("Mod+/", "Show keyboard click hints for visible controls."),
];

const DESKTOP_KEYBOARD_SHORTCUTS: Array<CommandReferenceItem> = [
    keyboard("Mod+O", "Open a file or folder from disk.", "Desktop app"),
    keyboard("Mod+Shift+E", "Open the workspace file browser.", "Desktop app"),
    keyboard("Mod+Shift+Q", "Quit Writeme.", "Desktop app"),
];

const EDITOR_KEYBOARD_SHORTCUTS: Array<CommandReferenceItem> = [
    keyboard("Mod+B", "Toggle bold text.", "Formatted editor"),
    keyboard("Mod+I", "Toggle italic text.", "Formatted editor"),
    keyboard("Mod+U", "Toggle underlined text.", "Formatted editor"),
    keyboard("Mod+E", "Toggle inline code.", "Formatted editor"),
    keyboard("Mod+Shift+S", "Toggle strikethrough text.", "Formatted editor"),
    keyboard("Mod+Shift+H", "Toggle highlighted text.", "Formatted editor"),
    keyboard("Mod+Shift+B", "Toggle a blockquote.", "Formatted editor"),
    keyboard("Mod+Shift+C", "Toggle a callout.", "Formatted editor"),
    keyboard("Mod+Alt+C", "Toggle a code block.", "Formatted editor"),
    keyboard("Mod+Alt+0", "Change the current block to a paragraph.", "Formatted editor"),
    keyboard("Mod+Alt+1–6", "Toggle heading levels 1 through 6.", "Formatted editor"),
    keyboard("Mod+Shift+7", "Toggle an ordered list.", "Formatted editor"),
    keyboard("Mod+Shift+8", "Toggle a bullet list.", "Formatted editor"),
    keyboard("Mod+Shift+9", "Toggle a task list.", "Formatted editor"),
    keyboard("Mod+Shift+L", "Align text to the left.", "Formatted editor"),
    keyboard("Mod+Shift+R", "Align text to the right.", "Formatted editor"),
    keyboard("Mod+Shift+J", "Justify text.", "Formatted editor"),
    keyboard("Mod+Alt+F", "Insert or open frontmatter.", "Formatted editor"),
    keyboard("Mod+Z", "Undo the last edit.", "Editor"),
    keyboard("Mod+Shift+Z", "Redo the last undone edit.", "Editor"),
    keyboard("Mod+Y", "Redo the last undone edit.", "Editor"),
    keyboard("Shift+Enter", "Insert a hard line break.", "Formatted editor"),
    keyboard("Mod+Enter", "Insert a hard line break.", "Formatted editor"),
    keyboard("Mod+Enter", "Toggle the selected task's completion state.", "Task list"),
    keyboard("Enter", "Split the current list item.", "List or task list"),
    keyboard("Tab", "Indent a list item, move to the next table cell, or indent code.", "Formatted editor"),
    keyboard("Shift+Tab", "Outdent a list item or move to the previous table cell.", "Formatted editor"),
    keyboard("Mod+A", "Select the contents of the current code block.", "Code block"),
    keyboard("Enter", "Move to the next search result.", "Find and replace"),
    keyboard("Shift+Enter", "Move to the previous search result.", "Find and replace"),
    keyboard("Escape", "Close find and replace.", "Find and replace"),
    keyboard("Mod+C", "Copy the selection as rich text and Markdown.", "Formatted editor"),
    keyboard("ArrowDown", "Leave a code block from its last line.", "Code block"),
    keyboard("Enter ×3", "Leave a code block after three empty lines.", "Code block"),
    keyboard("Mod+Enter", "Commit and push the current Git changes.", "Git sync dialog"),
];

const CONTEXTUAL_KEYBOARD_SHORTCUTS: Array<CommandReferenceItem> = [
    keyboard("ArrowUp / ArrowDown", "Move through note, file, and recent-item search results.", "Search lists"),
    keyboard("Enter", "Open the selected note, file, or recent item.", "Search lists"),
    keyboard("ArrowUp / ArrowDown", "Move through slash-command and note-link suggestions.", "Editor suggestions"),
    keyboard("Tab / Enter", "Choose the selected note-link suggestion.", "Note-link suggestions"),
    keyboard("Enter", "Choose the selected slash command.", "Slash commands"),
    keyboard("Arrow keys", "Move through emoji suggestions.", "Emoji picker"),
    keyboard("Enter", "Insert the selected emoji.", "Emoji picker"),
    keyboard(
        "Escape",
        "Close the active suggestion menu, selection toolbar, dialog, panel, or floating window.",
        "App",
    ),
    keyboard("Mod+Escape", "Close the floating window and all its overlays immediately.", "Floating windows"),
    keyboard("Enter", "Send a message.", "AI chat"),
    keyboard("Shift+Enter", "Insert a new line without sending.", "AI chat"),
    keyboard("Mod+Enter", "Submit the AI selection prompt.", "AI prompt"),
    keyboard("F2", "Rename the focused open file tab.", "Open tabs"),
    keyboard("ArrowUp / ArrowDown", "Move between notes. Enter opens one.", "Note list"),
    keyboard("Arrow keys", "Move through the file tree and expand or collapse folders.", "File tree"),
    keyboard("Enter / Space", "Open the focused file or folder.", "File tree"),
    keyboard("Delete / Backspace", "Ask to delete the focused file or folder.", "File tree"),
    keyboard("F2", "Rename the focused file, folder or note.", "Explorer"),
    keyboard("Mod+X, then Mod+V", "Move the focused file or folder to another folder.", "File tree"),
    keyboard("Letters", "Filter the files or the notes.", "Explorer"),
    keyboard("ArrowDown", "Go from the filter to the first file or note.", "Explorer"),
    keyboard("ArrowLeft / ArrowRight", "Make the explorer wider or narrower by 16 pixels.", "Explorer resize handle"),
    keyboard("Shift+ArrowLeft / Shift+ArrowRight", "Make the explorer wider or narrower by 32 pixels.", "Explorer resize handle"),
    keyboard("n / f / g / t / s", "Write a note, find a note, search the text of notes, open today's note or open Settings.", "Start screen"),
    keyboard("1 to 9", "Open the numbered recent note.", "Start screen"),
    keyboard("ArrowLeft / ArrowRight", "Resize the selected image by 10 pixels.", "Image"),
    keyboard("Shift+ArrowLeft / Shift+ArrowRight", "Resize the selected image by 50 pixels.", "Image"),
    keyboard("Enter / Space", "Open the selected image preview.", "Image"),
    keyboard("Letters", "Enter the two-letter code shown on a visible control.", "Keyboard click hints"),
    keyboard("Backspace", "Remove the last typed hint letter.", "Keyboard click hints"),
    keyboard("Enter", "Activate the matching hinted control.", "Keyboard click hints"),
];

const TEXT_INPUT_COMMANDS: Array<CommandReferenceItem> = [
    {
        trigger: "# through ######, then Space",
        description: "Create heading levels 1 through 6.",
        category: "Text command",
        context: "Start of a formatted-editor line",
    },
    {
        trigger: "-, *, or +, then Space",
        description: "Create a bullet list.",
        category: "Text command",
        context: "Start of a formatted-editor line",
    },
    {
        trigger: "1., then Space",
        description: "Create an ordered list.",
        category: "Text command",
        context: "Start of a formatted-editor line",
    },
    {
        trigger: "---, ___, or ***",
        description: "Insert a horizontal rule.",
        category: "Text command",
        context: "Start of a formatted-editor line",
    },
    {
        trigger: "``` or ~~~, then Space",
        description: "Create a code block.",
        category: "Text command",
        context: "Start of a formatted-editor line",
    },
    {
        trigger: "*text* or _text_",
        description: "Convert enclosed text to italic.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: "~~text~~",
        description: "Convert enclosed text to strikethrough.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: "`text`",
        description: "Convert enclosed text to inline code.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: "@note",
        description: "Search for and insert a link to another note.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: ":emoji",
        description: "Search for and insert an emoji.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: "[[note]] or ![[note]]",
        description: "Convert an Obsidian-style note link or embed.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: ">, >info, >warning, >alert, or >danger, then Space",
        description: "Create a blockquote with an optional theme.",
        category: "Text command",
        context: "Start of a formatted-editor line",
    },
    {
        trigger: "|>type, then Space",
        description: "Create a themed callout such as note, tip, warning, or caution.",
        category: "Text command",
        context: "Start of a formatted-editor line",
    },
    {
        trigger: "[ ] or [x], then Space",
        description: "Create an unchecked or checked task-list item.",
        category: "Text command",
        context: "Start of a formatted-editor line",
    },
    {
        trigger: "~text~",
        description: "Convert enclosed text to subscript.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: "`#hex`, `rgb(…)`, or `hsl(…)`",
        description: "Convert a color value to a color swatch.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: "HTTP(S) URL, then Space",
        description: "Convert a typed external URL to a link.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: "![youtube](URL), then Space",
        description: "Embed a YouTube video.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: "![video](URL), then Space",
        description: "Embed a video.",
        category: "Text command",
        context: "Formatted editor",
    },
    {
        trigger: "![pdf](path), then Space",
        description: "Embed a PDF.",
        category: "Text command",
        context: "Formatted editor",
    },
];

const FLOWCHART_KEYBOARD_SHORTCUTS: Array<CommandReferenceItem> = [
    keyboard("+", "Zoom in.", "Flowchart preview"),
    keyboard("-", "Zoom out.", "Flowchart preview"),
    keyboard("0", "Reset zoom and pan.", "Flowchart preview"),
    keyboard("Arrow keys", "Pan the diagram.", "Flowchart preview"),
    keyboard("?", "Show or hide flowchart keyboard help.", "Flowchart preview"),
];

export function getCommandReference({ isDesktopApp, settings }: CommandReferenceOptions): Array<CommandReferenceItem> {
    const tabShortcuts = [
        keyboard(isDesktopApp ? "Mod+1–8" : "Mod+Shift+1–8", "Switch directly to one of the first eight open tabs."),
        keyboard(isDesktopApp ? "Mod+9" : "Mod+Shift+9", "Switch directly to the last open tab."),
    ];

    const desktopGlobalShortcuts = isDesktopApp
        ? [
              keyboard(settings.quickNoteShortcut, "Open a new quick note from anywhere.", "Desktop global"),
              keyboard(settings.mathNoteShortcut, "Open a new math note from anywhere.", "Desktop global"),
              keyboard(settings.floatingEditorShortcut, "Open the floating editor from anywhere.", "Desktop global"),
              ...DESKTOP_KEYBOARD_SHORTCUTS,
          ]
        : [];

    const textCommands = TEXT_COMMAND_REFERENCE.map(({ trigger, description }): CommandReferenceItem => ({
        trigger,
        description,
        category: "Text command",
        context: "Formatted editor",
    }));

    const slashCommands = SLASH_COMMAND_REFERENCE.map(({ trigger, description }): CommandReferenceItem => ({
        trigger,
        description,
        category: "Slash command",
        context: "Formatted editor",
    }));

    return [
        ...desktopGlobalShortcuts,
        ...APP_KEYBOARD_SHORTCUTS,
        ...commandShortcuts(settings.keyOverrides ?? {}, settings.sequenceChord ?? DEFAULT_SEQUENCE_CHORD),
        ...tabShortcuts,
        ...EDITOR_KEYBOARD_SHORTCUTS,
        ...CONTEXTUAL_KEYBOARD_SHORTCUTS,
        ...FLOWCHART_KEYBOARD_SHORTCUTS,
        ...TEXT_INPUT_COMMANDS,
        ...textCommands,
        ...slashCommands,
    ];
}
