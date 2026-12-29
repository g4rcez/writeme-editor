import { css } from "@g4rcez/components";
import { CommandIcon } from "@phosphor-icons/react/dist/csr/Command";
import { FolderSimpleIcon } from "@phosphor-icons/react/dist/csr/FolderSimple";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import type { JSX } from "react";
import { useLocation } from "react-router-dom";
import { mapShortcutOS } from "@/app/elements/shortcut-items";
import { NeovimStatus } from "@/app/extensions/neovim/status";
import { useKeyHint, withKeyHint } from "@/app/keyboard/use-key-hint";
import { useSequenceChord } from "@/app/keyboard/use-key-settings";
import { useSequenceStore } from "@/app/keyboard/sequence-store";
import { pickerDispatch } from "@/app/picker/picker-store";
import { useWorkspacePath } from "@/app/hooks/use-workspace-path";
import { getRelativePath } from "@/lib/file-utils";
import { useGlobalStore } from "@/store/global.store";
import { uiDispatch, useUIStore } from "@/store/ui.store";
import { NoteSaveStatus } from "./note-save-status";
import { useEditorCounts } from "./note-footer";

const PAGE_LABELS: ReadonlyArray<readonly [string, string]> = [
    ["/notes", "All notes"],
    ["/tasks", "Open tasks"],
    ["/today", "Today"],
    ["/calendar", "Calendar"],
    ["/read-it-later", "Read it later"],
    ["/settings", "Settings"],
    ["/views", "Views"],
    ["/groups", "Groups"],
    ["/tags", "Tags"],
    ["/chat", "AI chat"],
    ["/terminal", "Terminal"],
    ["/examples", "Examples"],
];

const isNotePath = (pathname: string): boolean => pathname.startsWith("/note/") || pathname.startsWith("/quicknote/");

/** Where the user is: the path of the open note, or the name of the page. */
function placeLabel(pathname: string, notePath: string | null, directory: string | null, title: string): string {
    if (isNotePath(pathname)) {
        if (!notePath) {return `${title || "Untitled"} · Local note`;}
        return directory ? getRelativePath(directory, notePath) : notePath;
    }
    if (pathname === "/") {return "Home";}
    return PAGE_LABELS.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "Workspace";
}

const statusButton =
    "writeme-status-button flex items-center justify-center text-xs text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

function Words({ noteId }: { noteId: string }): JSX.Element {
    const { counts, activeEditor } = useEditorCounts(noteId);
    return (
        <>
            <span className="tabular-nums">{counts.words} words</span>
            <NeovimStatus editor={activeEditor} />
        </>
    );
}

/**
 * The line under the editor: where you are, whether the note is saved, the keys typed in a sequence so far, the number of
 * words, and buttons for the lists and the explorer, for people who use the mouse or a touch screen.
 */
export function StatusLine(): JSX.Element {
    const { pathname } = useLocation();
    const [state] = useGlobalStore((current) => ({ note: current.note, directory: current.directory }));
    const [ui] = useUIStore((current) => ({ explorerOpen: current.explorerOpen }));
    const [sequence] = useSequenceStore((current) => ({ active: current.active, keys: current.keys }));
    const chord = useSequenceChord();
    const workspacePath = useWorkspacePath(state.directory);
    const onNote = isNotePath(pathname) && state.note !== null;
    const place = placeLabel(pathname, state.note?.filePath ?? null, state.directory, state.note?.title ?? "");
    const notesKey = useKeyHint("notes.find");
    const commandsKey = useKeyHint("palette.open");
    const explorerKey = useKeyHint("view.toggle-explorer");

    return (
        <footer role="contentinfo" className="writeme-editor-status-bar writeme-status-line print:hidden" aria-label="Status">
            <span
                className="hidden max-w-[40%] shrink-0 truncate font-mono text-xs text-muted-foreground sm:inline"
                title={state.directory ?? undefined}
                aria-label="Workspace folder"
            >
                {workspacePath}
            </span>
            <span aria-hidden="true" className="-mx-1 hidden text-muted-foreground/50 sm:inline">
                ·
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={state.note?.filePath ?? place}>
                {place}
            </span>
            {onNote && state.note ? <NoteSaveStatus noteId={state.note.id} /> : null}
            {sequence.active ? (
                <span role="status" aria-label="Keys typed" className="rounded bg-primary/15 px-1.5 text-xs font-medium text-primary">
                    {mapShortcutOS(chord)} {sequence.keys.join(" ")}
                </span>
            ) : null}
            {onNote && state.note ? <Words noteId={state.note.id} /> : null}
            <div role="group" aria-label="Open" className="writeme-status-group">
                <button
                    type="button"
                    className={statusButton}
                    title={withKeyHint("Find notes", notesKey)}
                    aria-label="Notes"
                    onClick={() => pickerDispatch.open("notes")}
                >
                    <MagnifyingGlassIcon size={14} aria-hidden="true" />
                </button>
                <button
                    type="button"
                    className={statusButton}
                    title={withKeyHint("Commands", commandsKey)}
                    aria-label="Commands"
                    onClick={() => pickerDispatch.open("commands")}
                >
                    <CommandIcon size={14} aria-hidden="true" />
                </button>
                <button
                    type="button"
                    className={css(statusButton, ui.explorerOpen && "bg-primary/10 text-primary")}
                    title={withKeyHint("Explorer", explorerKey)}
                    aria-label="Explorer"
                    aria-pressed={ui.explorerOpen}
                    onClick={() => uiDispatch.toggleExplorer()}
                >
                    <FolderSimpleIcon size={14} aria-hidden="true" />
                </button>
            </div>
        </footer>
    );
}
