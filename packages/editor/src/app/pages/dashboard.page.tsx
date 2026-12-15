import { Button } from "@g4rcez/components";
import { FilePdfIcon } from "@phosphor-icons/react/dist/csr/FilePdf";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Note } from "@/store/note";
import { mapShortcutOS } from "@/app/elements/shortcut-items";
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

const FEW_RECENT_NOTES = 5;
const MAX_RECENT_NOTES = 9;

/** The notes the start screen offers: the ones that are written text, not templates, drawings or deleted notes. */
const isStartNote = (note: Note): boolean =>
    note.deletedAt === null && (note.noteType === "note" || note.noteType === "meeting-note" || note.noteType === "task");

const byRecentEdit = (left: Note, right: Note): number =>
    new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();

const START_ACTIONS = [
    { key: "n", label: "Write a note", action: "new-note" },
    { key: "f", label: "Find a note by title", action: "find" },
    { key: "g", label: "Search the text of notes", action: "search-text" },
    { key: "t", label: "Today's note", action: "today" },
    { key: "s", label: "Open Settings", action: "settings" },
] as const satisfies ReadonlyArray<{ key: string; label: string; action: StartKeyAction["kind"] }>;

const INTRO_KEYS = [
    { keys: "Mod+K", label: "Find a note" },
    { keys: "Mod+Shift+F", label: "Search the text of every note" },
    { keys: "Mod+Shift+P", label: "Run a command" },
    { keys: "Mod+B", label: "Show or hide the explorer" },
    { keys: "Mod+;", label: "Start a key sequence: a list shows what comes next" },
] as const;

const Kbd = ({ children }: { children: ReactNode }) => (
    <kbd className="shrink-0 rounded-[5px] border border-border bg-card-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
        {children}
    </kbd>
);

/** One line that teaches the keys that matter most, once. */
function Intro({ onDismiss }: { onDismiss: () => void }) {
    return (
        <section
            aria-labelledby="start-intro-heading"
            className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-primary/10 px-4 py-2 text-sm text-muted-foreground"
        >
            <h2 id="start-intro-heading" className="sr-only">
                Five keys to start
            </h2>
            <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                {INTRO_KEYS.map(({ keys, label }) => (
                    <li key={keys} className="flex items-center gap-2" title={label}>
                        <Kbd>{mapShortcutOS(keys)}</Kbd>
                        <span>{label}</span>
                    </li>
                ))}
            </ul>
            <button
                type="button"
                onClick={onDismiss}
                className="min-h-11 rounded-md px-2 text-sm font-medium text-foreground hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                Got it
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

    useEffect(() => {
        const hour = new Date().getHours();
        if (hour < 12) {setGreeting("Good morning");}
        else if (hour < 18) {setGreeting("Good afternoon");}
        else {setGreeting("Good evening");}
    }, []);

    const createNewNote = () => dispatch.setCreateNoteDialog({ isOpen: true, type: "note" });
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
        <div className="writeme-home-shell min-h-full bg-background selection:bg-primary/20">
            <section className="mx-auto flex w-full max-w-[640px] flex-col gap-7 px-4 pt-8 pb-16 sm:pt-12">
                {!introSeen && !phone ? <Intro onDismiss={dismissIntro} /> : null}

                <div className="flex flex-col gap-3">
                    <p className="text-sm text-muted-foreground">{greeting || "Your private workspace"}</p>
                    <h1 className="text-balance text-2xl font-medium leading-tight tracking-tight text-muted-foreground">
                        Your notes, <span className="text-foreground">ready when you are.</span>
                    </h1>
                    <button
                        type="button"
                        onClick={onSearch}
                        aria-label="Find a note"
                        className="flex h-[54px] w-full items-center gap-3 rounded-[14px] border border-border bg-card-background px-[18px] text-left text-base text-muted-foreground transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <MagnifyingGlassIcon size={18} aria-hidden="true" />
                        <span className="flex-1">Find or create a note…</span>
                        <Kbd>{mapShortcutOS("Mod+K")}</Kbd>
                    </button>
                    <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
                        <Button type="button" theme="ghost-muted" size="small" className="min-h-11" onClick={createNewNote}>
                            New note
                            <Kbd>{mapShortcutOS("Mod+N")}</Kbd>
                        </Button>
                        <Button
                            type="button"
                            theme="ghost-muted"
                            size="small"
                            className="min-h-11"
                            onClick={() => dispatch.setCreateNoteDialog({ isOpen: true, type: "freehand" })}
                        >
                            <PencilSimpleIcon size={15} aria-hidden="true" />
                            <span>Handwritten note</span>
                        </Button>
                        <Button
                            type="button"
                            theme="ghost-muted"
                            size="small"
                            className="min-h-11"
                            onClick={() => dispatch.setCreateNoteDialog({ isOpen: true, type: "task" })}
                        >
                            <span>Task board</span>
                        </Button>
                        <Button
                            type="button"
                            theme="ghost-muted"
                            size="small"
                            className="min-h-11"
                            onClick={() => dispatch.setCreateNoteDialog({ isOpen: true, type: "pdf" })}
                        >
                            <FilePdfIcon size={15} aria-hidden="true" />
                            <span>Import PDF</span>
                        </Button>
                        <NoteTypeGuide />
                    </div>
                </div>

                <section aria-labelledby="recent-notes-heading" className="min-w-0">
                    <h2
                        id="recent-notes-heading"
                        className="mb-1 text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground"
                    >
                        Pick up where you left off
                    </h2>
                    {recent.length > 0 ? (
                        <ul>
                            {recent.map((note: Note, index) => (
                                <RecentRow key={note.id} note={note} number={index + 1} />
                            ))}
                        </ul>
                    ) : (
                        <div className="flex flex-col gap-1 py-4">
                            <p className="text-sm font-medium text-foreground">Start with one small thought.</p>
                            <p className="text-sm text-muted-foreground">Create a note to get started.</p>
                        </div>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-x-4">
                        {allRecent.length > FEW_RECENT_NOTES ? (
                            <button
                                type="button"
                                onClick={() => setShowAll((current) => !current)}
                                aria-expanded={showAll}
                                className="min-h-11 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                {showAll ? "Show fewer" : `More notes (${allRecent.length - FEW_RECENT_NOTES})`}
                            </button>
                        ) : null}
                        <Link
                            to="/notes"
                            className="flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            All notes
                        </Link>
                    </div>
                </section>

                <section aria-labelledby="start-keys-heading">
                    <h2 id="start-keys-heading" className="sr-only">
                        Start with one key
                    </h2>
                    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
                        {START_ACTIONS.map(({ key, label, action }) => (
                            <li key={key}>
                                <button
                                    type="button"
                                    aria-keyshortcuts={key}
                                    onClick={() => runStartKey({ kind: action } as StartKeyAction)}
                                    className="flex min-h-11 items-center gap-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                    <Kbd>{key}</Kbd>
                                    <span>{label}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                    <p className="text-xs text-muted-foreground">
                        Close the note you are in with <kbd className="font-mono">{mapShortcutOS("Mod+W")}</kbd>. The keys
                        above work while nothing is selected.
                    </p>
                </section>
            </section>
        </div>
    );
}
