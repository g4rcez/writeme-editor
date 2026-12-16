import { Button, css } from "@g4rcez/components";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Note } from "@/store/note";
import { compactShortcut } from "@/app/elements/shortcut-items";
import { Dates } from "@/lib/dates";
import { pickerDispatch } from "@/app/picker/picker-store";
import { useGlobalStore } from "@/store/global.store";
import { NoteTypeGuide } from "@/app/components/note-type-guide";
import { useStartScreenKeys } from "@/app/hooks/use-start-screen-keys";
import { usePhoneShell } from "@/app/hooks/use-is-compact";
import { openNote, openTodayNote } from "@/app/picker/open-note";
import { dismissIntro, useIntroSeen } from "@/lib/start-intro";
import type { StartKeyAction } from "@/lib/start-keys";
import { useNoteContents } from "@/lib/note-contents";
import { useWorkspacePath } from "@/app/hooks/use-workspace-path";
import { isElectron } from "@/lib/is-electron";
import { tildaDir } from "@/lib/file-utils";
import { openRecentWorkspace } from "@/lib/open-recent-workspace";
import { otherWorkspaces, workspaceName } from "@/lib/recent-workspaces";
import { SettingsService } from "@/store/settings";

const FEW_RECENT_NOTES = 5;
const SHOWN_WORKSPACES = 3;
const MAX_RECENT_NOTES = 9;

/** The notes the start screen offers: the ones that are written text, not templates, drawings or deleted notes. */
const isStartNote = (note: Note): boolean =>
    note.deletedAt === null && (note.noteType === "note" || note.noteType === "meeting-note" || note.noteType === "task");

const byRecentEdit = (left: Note, right: Note): number =>
    new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();

const START_ACTIONS = [
    { key: "n", short: "new", label: "Write a note", action: "new-note" },
    { key: "f", short: "find", label: "Find a note by title", action: "find" },
    { key: "g", short: "text", label: "Search the text of notes", action: "search-text" },
    { key: "t", short: "today", label: "Today's note", action: "today" },
    { key: "s", short: "settings", label: "Open Settings", action: "settings" },
] as const satisfies ReadonlyArray<{ key: string; short: string; label: string; action: StartKeyAction["kind"] }>;

const INTRO_KEYS = [
    { keys: "Mod+K", short: "notes", label: "Find a note" },
    { keys: "Mod+Shift+F", short: "text", label: "Search the text of every note" },
    { keys: "Mod+Shift+P", short: "commands", label: "Run a command" },
    { keys: "Mod+B", short: "explorer", label: "Show or hide the explorer" },
    { keys: "Mod+;", short: "sequences", label: "Start a key sequence: a list shows what comes next" },
] as const;

const LOGO_PATH =
    "m527.912 458.028 33.346 20.489 -33.346 20.494v39.3l33.346 20.494 -33.346 20.489v39.199l62.897 -35.637v-48.107l-28.394 -16.085 28.394 -16.091v-48.107l-62.897 -35.637zm152.624 41.084v-0.102l-33.346 -20.494 33.346 -20.489v-39.199l-62.897 35.637v48.107l28.394 16.091 -28.394 16.085v48.107l62.897 35.637v-39.199l-33.346 -20.489 33.346 -20.494z";

/** The Writeme mark, drawn in the text colour so it follows the theme. */
const Logo = () => (
    <svg viewBox="522 413 163 210" className="h-20 w-auto text-foreground" fill="currentColor" aria-hidden="true">
        <path d={LOGO_PATH} />
    </svg>
);

const homeShortPath = (home: string | null, directory: string): string => (home ? tildaDir(home, directory) : directory);

const Kbd = ({ children }: { children: ReactNode }) => (
    <kbd className="shrink-0 whitespace-nowrap rounded-[5px] border border-border bg-card-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
        {children}
    </kbd>
);

const quietButton =
    "flex min-h-11 items-center gap-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** One line that teaches the keys that matter most, once. */
function Intro({ onDismiss }: { onDismiss: () => void }) {
    return (
        <section
            aria-labelledby="start-intro-heading"
            className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-0 rounded-xl bg-primary/10 py-0 pr-2 pl-3.5 text-[13px] text-muted-foreground"
        >
            <h2 id="start-intro-heading" className="sr-only">
                Five keys to start
            </h2>
            <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                {INTRO_KEYS.map(({ keys, short, label }) => (
                    <li key={keys} className="flex items-center gap-1.5 whitespace-nowrap" title={label}>
                        <Kbd>{compactShortcut(keys)}</Kbd>
                        <span>{short}</span>
                    </li>
                ))}
            </ul>
            <button
                type="button"
                onClick={onDismiss}
                className="min-h-11 rounded-md px-2 text-[13px] font-medium text-foreground hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                Dismiss
            </button>
        </section>
    );
}

function RecentRow({ note, number }: { note: Note; number: number }) {
    return (
        <li>
            <Link
                to={`/note/${note.id}`}
                aria-keyshortcuts={String(number)}
                className="group flex min-h-11 items-center gap-3.5 border-b border-border/40 text-sm transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
                <kbd
                    aria-hidden="true"
                    className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-card-background font-mono text-xs text-muted-foreground"
                >
                    {number}
                </kbd>
                <span className="min-w-0 flex-1 truncate font-medium text-foreground group-hover:text-primary">
                    {note.title || "Untitled"}
                </span>
                <time className="shrink-0 text-xs text-muted-foreground" dateTime={new Date(note.updatedAt).toISOString()}>
                    {Dates.yearMonthDay(new Date(note.updatedAt))}
                </time>
            </Link>
        </li>
    );
}

export default function DashboardPage() {
    const [state, dispatch] = useGlobalStore();
    const navigate = useNavigate();
    const [greeting, setGreeting] = useState("");
    const [showAll, setShowAll] = useState(false);
    const workspacePath = useWorkspacePath(state.directory);
    const recentWorkspaces = useMemo(
        () => (isElectron() ? otherWorkspaces(SettingsService.load().recentWorkspaces, state.directory) : []),
        [state.directory],
    );
    const openWorkspace = useCallback(async (directory: string): Promise<void> => {
        if ((await openRecentWorkspace(directory)) === "missing") {pickerDispatch.open("workspaces");}
    }, []);

    useEffect(() => {
        const hour = new Date().getHours();
        if (hour < 12) {setGreeting("Good morning");}
        else if (hour < 18) {setGreeting("Good afternoon");}
        else {setGreeting("Good evening");}
    }, []);

    const onSearch = () => pickerDispatch.open("notes");

    const allRecent = useMemo(
        () => state.notes.filter(isStartNote).toSorted(byRecentEdit).slice(0, MAX_RECENT_NOTES),
        [state.notes],
    );
    const recent = showAll ? allRecent : allRecent.slice(0, FEW_RECENT_NOTES);
    useNoteContents(recent.map((note) => note.id));

    const phone = usePhoneShell();
    const introSeen = useIntroSeen();
    const runStartKey = useCallback(
        (action: StartKeyAction): void => {
            if (action.kind === "new-note") {dispatch.setCreateNoteDialog({ isOpen: true, type: "note" });}
            else if (action.kind === "find") {pickerDispatch.open("notes");}
            else if (action.kind === "search-text") {pickerDispatch.open("text");}
            else if (action.kind === "today") {void openTodayNote(navigate);}
            else if (action.kind === "settings") {navigate("/settings");}
            else {
                const note = recent[action.index];
                if (note) {void openNote(note.id, navigate);}
            }
        },
        [dispatch, navigate, recent],
    );
    useStartScreenKeys(recent.length, runStartKey);

    return (
        <div className="writeme-home-shell flex min-h-full flex-col bg-background selection:bg-primary/20">
            <section className="mx-auto my-auto flex w-full max-w-[640px] flex-col gap-7 px-4 pt-8 pb-8 sm:pb-[12vh]">
                <header className="flex flex-col items-center gap-2 text-center">
                    <Logo />
                    <p
                        className="max-w-full truncate font-mono text-xs text-muted-foreground"
                        title={state.directory ?? undefined}
                        aria-label="Current workspace"
                    >
                        {workspacePath}
                    </p>
                </header>

                {!introSeen && !phone ? <Intro onDismiss={dismissIntro} /> : null}

                <div className="flex flex-col gap-2.5">
                    <p className="text-sm text-muted-foreground">{greeting || "Your private workspace"}</p>
                    <h1 className="sr-only">Your notes, ready when you are.</h1>
                    <button
                        type="button"
                        onClick={onSearch}
                        aria-label="Find a note"
                        className="flex h-[54px] w-full items-center gap-3 rounded-[14px] border border-border bg-card-background px-[18px] text-left text-base text-muted-foreground transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <MagnifyingGlassIcon size={18} aria-hidden="true" />
                        <span className="flex-1">Find or create a note…</span>
                        <Kbd>{compactShortcut("Mod+K")}</Kbd>
                    </button>
                </div>

                <section aria-labelledby="recent-notes-heading" className="min-w-0">
                    <div className="flex items-center justify-between gap-3">
                        <h2
                            id="recent-notes-heading"
                            className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground"
                        >
                            Pick up where you left off
                        </h2>
                        <div className="flex items-center gap-4">
                            {allRecent.length > FEW_RECENT_NOTES ? (
                                <button
                                    type="button"
                                    onClick={() => setShowAll((current) => !current)}
                                    aria-expanded={showAll}
                                    className={quietButton}
                                >
                                    {showAll ? "Show fewer" : `More notes (${allRecent.length - FEW_RECENT_NOTES})`}
                                </button>
                            ) : null}
                            <Link to="/notes" className={quietButton}>
                                All notes
                            </Link>
                        </div>
                    </div>
                    {recent.length > 0 ? (
                        <ul>
                            {recent.map((note: Note, index) => (
                                <RecentRow key={note.id} note={note} number={index + 1} />
                            ))}
                        </ul>
                    ) : (
                        <div className="flex flex-col gap-1 py-3">
                            <p className="text-sm font-medium text-foreground">Start with one small thought.</p>
                            <p className="text-sm text-muted-foreground">Create a note to get started.</p>
                        </div>
                    )}
                </section>

                <div className="flex flex-col gap-1">
                    <div className="-ml-3 flex flex-wrap items-center gap-x-1 text-[13px]">
                        <span className="sr-only">Start something else</span>
                        <Button
                            type="button"
                            theme="ghost-muted"
                            size="small"
                            className="min-h-11! text-[13px]!"
                            onClick={() => dispatch.setCreateNoteDialog({ isOpen: true, type: "freehand" })}
                        >
                            Handwritten note
                        </Button>
                        <Button
                            type="button"
                            theme="ghost-muted"
                            size="small"
                            className="min-h-11! text-[13px]!"
                            onClick={() => dispatch.setCreateNoteDialog({ isOpen: true, type: "task" })}
                        >
                            Task board
                        </Button>
                        <Button
                            type="button"
                            theme="ghost-muted"
                            size="small"
                            className="min-h-11! text-[13px]!"
                            onClick={() => dispatch.setCreateNoteDialog({ isOpen: true, type: "pdf" })}
                        >
                            Import PDF
                        </Button>
                        <NoteTypeGuide theme="ghost-muted" className="min-h-11! text-[13px]!" />
                    </div>

                    {recentWorkspaces.length > 0 ? (
                        <nav aria-label="Recent workspaces" className="flex flex-wrap items-center gap-x-1 text-[13px]">
                            <span className="mr-1 text-muted-foreground">Workspaces</span>
                            {recentWorkspaces.slice(0, SHOWN_WORKSPACES).map((directory) => (
                                <button
                                    key={directory}
                                    type="button"
                                    className={css(quietButton, "px-2 font-mono")}
                                    title={homeShortPath(state.homedir, directory)}
                                    onClick={() => void openWorkspace(directory)}
                                >
                                    {workspaceName(directory)}
                                </button>
                            ))}
                            <button
                                type="button"
                                className={css(quietButton, "px-2")}
                                onClick={() => pickerDispatch.open("workspaces")}
                            >
                                {recentWorkspaces.length > SHOWN_WORKSPACES ? "More…" : "Open a folder…"}
                            </button>
                        </nav>
                    ) : null}

                    <section aria-labelledby="start-keys-heading">
                        <h2 id="start-keys-heading" className="sr-only">
                            Start with one key
                        </h2>
                        <ul className="flex flex-wrap items-center gap-x-5 gap-y-0">
                            {START_ACTIONS.map(({ key, short, label, action }) => (
                                <li key={key}>
                                    <button
                                        type="button"
                                        aria-label={label}
                                        aria-keyshortcuts={key}
                                        onClick={() => runStartKey({ kind: action } as StartKeyAction)}
                                        className={quietButton}
                                    >
                                        <Kbd>{key}</Kbd>
                                        <span aria-hidden="true">{short}</span>
                                    </button>
                                </li>
                            ))}
                            <li className="flex min-h-11 items-center gap-1.5 text-[13px] text-muted-foreground">
                                <Kbd>{compactShortcut("Mod+W")}</Kbd>
                                <span>close</span>
                            </li>
                        </ul>
                    </section>
                </div>
            </section>
        </div>
    );
}
