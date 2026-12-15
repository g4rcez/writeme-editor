import { Button } from "@g4rcez/components";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { FilePlusIcon } from "@phosphor-icons/react/dist/csr/FilePlus";
import { FilePdfIcon } from "@phosphor-icons/react/dist/csr/FilePdf";
import { FileTextIcon } from "@phosphor-icons/react/dist/csr/FileText";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { RobotIcon } from "@phosphor-icons/react/dist/csr/Robot";
import { StarIcon } from "@phosphor-icons/react/dist/csr/Star";
import { TagIcon } from "@phosphor-icons/react/dist/csr/Tag";
import { type ComponentType, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Note } from "@/store/note";
import { mapShortcutOS } from "@/app/elements/shortcut-items";
import { Dates } from "@/lib/dates";
import { supportsAI } from "@/lib/platform";
import { tildaDir } from "@/lib/file-utils";
import { pickerDispatch } from "@/app/picker/picker-store";
import { useGlobalStore } from "@/store/global.store";
import { NoteTypeGuide } from "@/app/components/note-type-guide";
import { useStartScreenKeys } from "@/app/hooks/use-start-screen-keys";
import { usePhoneShell } from "@/app/hooks/use-is-compact";
import { openNote, openTodayNote } from "@/app/picker/open-note";
import { dismissIntro, useIntroSeen } from "@/lib/start-intro";
import type { StartKeyAction } from "@/lib/start-keys";
import { useNoteContents } from "@/lib/note-contents";
import { isNoteStub } from "@/store/note";

type DashboardIcon = ComponentType<{
    size?: number;
    className?: string;
    strokeWidth?: number;
}>;

type ActionCardProps = {
    icon: DashboardIcon;
    title: string;
    description: string;
    shortcut: string | null;
    onClick: () => void;
};

function ActionCard({ title, description, icon: Icon, onClick, shortcut }: ActionCardProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={title}
            className="group flex min-h-20 items-center gap-3 border-b border-border/40 px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-muted/30 active:bg-muted/50 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:border-b-0 md:border-r md:px-4 md:last:border-r-0"
        >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
                <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground group-hover:text-primary">{title}</span>
                <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{description}</span>
            </span>
            {shortcut ? (
                <kbd className="shrink-0 rounded-md bg-muted px-1.5 py-1 font-mono text-[10px] text-muted-foreground">
                    {shortcut}
                </kbd>
            ) : null}
        </button>
    );
}

function getNotePreview(note: Note): string {
    if (isNoteStub(note)) {return "Loading preview…";}
    return note.content.slice(0, 160).replaceAll(/[#*`]/g, "").replaceAll(/\s+/g, " ").trim() || "No content yet";
}

function RecentNoteRow({ note, number }: { note: Note; number: number }) {
    return (
        <li>
            <Link
                to={`/note/${note.id}`}
                aria-keyshortcuts={String(number)}
                className="group flex min-h-20 items-center gap-3 border-b border-border/35 px-4 py-3 transition-colors last:border-b-0 hover:bg-muted/30 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:gap-4 sm:px-5"
            >
                <kbd
                    aria-hidden="true"
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted/50 font-mono text-sm text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary"
                >
                    {number}
                </kbd>
                <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                        <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">
                            {note.title || "Untitled"}
                        </span>
                        {note.favorite ? (
                            <StarIcon size={12} weight="fill" className="shrink-0 text-warn" aria-hidden="true" />
                        ) : null}
                    </span>
                    <span className="mt-1 block truncate text-xs leading-5 text-muted-foreground">
                        {getNotePreview(note)}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <time dateTime={new Date(note.updatedAt).toISOString()}>
                            {Dates.yearMonthDay(new Date(note.updatedAt))}
                        </time>
                        {note.tags.length > 0 ? (
                            <span className="flex min-w-0 items-center gap-1">
                                <TagIcon size={12} aria-hidden="true" />
                                <span className="truncate">{note.tags[0]}</span>
                            </span>
                        ) : null}
                    </span>
                </span>
                <ArrowRightIcon
                    size={16}
                    className="shrink-0 text-muted-foreground opacity-0 transition-[opacity,transform] group-hover:translate-x-0.5 group-hover:opacity-100 group-focus-visible:opacity-100"
                    aria-hidden="true"
                />
            </Link>
        </li>
    );
}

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

function Intro({ onDismiss }: { onDismiss: () => void }) {
    return (
        <section
            aria-labelledby="start-intro-heading"
            className="rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-5"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">Welcome</p>
                    <h2 id="start-intro-heading" className="text-xl font-semibold text-foreground">
                        Five keys to start
                    </h2>
                </div>
                <Button type="button" theme="outlined" size="small" className="min-h-11" onClick={onDismiss}>
                    Got it
                </Button>
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {INTRO_KEYS.map(({ keys, label }) => (
                    <li key={keys} className="flex items-center justify-between gap-3 text-sm text-foreground">
                        <span>{label}</span>
                        <kbd className="shrink-0 rounded border border-border bg-background px-2 py-1 font-mono text-xs">
                            {mapShortcutOS(keys)}
                        </kbd>
                    </li>
                ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
                Everything else is a command, and your files are in the explorer. Run "Show the introduction" from the
                commands to see this again.
            </p>
        </section>
    );
}

export default function DashboardPage() {
    const [state, dispatch] = useGlobalStore();
    const navigate = useNavigate();
    const [cwd, setCwd] = useState<string | null>(null);
    const [greeting, setGreeting] = useState("");

    useEffect(() => {
        const hour = new Date().getHours();
        if (hour < 12) {setGreeting("Good morning");}
        else if (hour < 18) {setGreeting("Good afternoon");}
        else {setGreeting("Good evening");}

        if (!window.electronAPI) {return;}
        if (state.directory) {
            window.electronAPI.env.getHome().then((home) => {
                setCwd(tildaDir(home, state.directory ?? home));
            });
        } else {
            window.electronAPI.env.getHome().then(setCwd);
        }
    }, [state.directory]);

    const onSearch = () => pickerDispatch.open("notes");
    const createNewNote = () => dispatch.setCreateNoteDialog({ isOpen: true, type: "note" });
    const openAiAssistant = () => navigate("/chat");
    const viewAllFavorites = () => {
        pickerDispatch.open("favorites");
    };

    const favoriteNotes = state.notes.filter((note: Note) => note.favorite);
    const favorites = favoriteNotes.slice(0, 4);
    const recent = useMemo(
        () => state.notes.filter(isStartNote).toSorted(byRecentEdit).slice(0, MAX_RECENT_NOTES),
        [state.notes],
    );
    useNoteContents([...recent, ...favorites].map((note) => note.id));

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
            <section className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-5 sm:px-6 sm:py-7 xl:px-8">
                <header className="relative isolate overflow-hidden rounded-2xl border border-border/55 bg-gradient-to-br from-primary/10 via-card-background to-card-background p-5 shadow-sm shadow-primary/5 sm:p-7 xl:p-8">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-16 -top-20 hidden size-64 rounded-full border border-primary/10 sm:block"
                    />
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute right-10 top-8 hidden size-32 rounded-full border border-primary/10 sm:block"
                    />
                    <div className="relative">
                        <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
                            <div className="min-w-0 max-w-2xl">
                                <p className="mb-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
                                    <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                                    {greeting || "Your private workspace"}
                                </p>
                                <h1 className="text-balance text-4xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl">
                                    Your notes, <span className="text-primary">ready when you are.</span>
                                </h1>
                                <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
                                    Create a note, find something you wrote, or pick up where you left off.
                                </p>
                            </div>
                            <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap xl:w-1/2 xl:shrink-0">
                                <Button type="button" theme="primary" onClick={createNewNote}>
                                    <FilePlusIcon size={17} aria-hidden="true" />
                                    <span>New note</span>
                                    <kbd className="rounded bg-button-primary-text/15 px-1.5 py-0.5 font-mono text-xs text-button-primary-text/80">
                                        ⌘ N
                                    </kbd>
                                </Button>
                                <Button type="button" theme="outlined" className="min-h-11" onClick={() => dispatch.setCreateNoteDialog({ isOpen: true, type: "freehand" })}>
                                    <PencilSimpleIcon size={17} aria-hidden="true" />
                                    <span>Handwritten note</span>
                                </Button>
                                <Button type="button" theme="outlined" className="min-h-11" onClick={() => dispatch.setCreateNoteDialog({ isOpen: true, type: "task" })}>
                                    <span>Task board</span>
                                </Button>
                                <Button type="button" theme="outlined" className="min-h-11" onClick={() => dispatch.setCreateNoteDialog({ isOpen: true, type: "pdf" })}>
                                    <FilePdfIcon size={17} aria-hidden="true" />
                                    <span>Import PDF</span>
                                </Button>
                                <Button type="button" theme="outlined" onClick={onSearch}>
                                    <MagnifyingGlassIcon size={17} aria-hidden="true" />
                                    <span>Find a note</span>
                                    <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                        {mapShortcutOS("mod+k")}
                                    </kbd>
                                </Button>
                                <NoteTypeGuide />
                            </div>
                        </div>
                        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-border/45 pt-4">
                            <span className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg border border-border/45 bg-background/40 px-3 py-1 text-xs">
                                <span className="shrink-0 text-muted-foreground">Workspace</span>
                                <span className="min-w-0 truncate font-mono text-foreground" title={cwd ?? undefined}>
                                    {cwd ?? "Local files"}
                                </span>
                            </span>
                            <span className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border/45 bg-background/40 px-3 py-1 text-xs text-muted-foreground">
                                <FileTextIcon size={14} aria-hidden="true" />
                                <strong className="font-semibold text-foreground">{state.notes.length}</strong>
                                {state.notes.length === 1 ? "note" : "notes"}
                            </span>
                            <span className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border/45 bg-background/40 px-3 py-1 text-xs text-muted-foreground">
                                <StarIcon size={14} aria-hidden="true" />
                                <strong className="font-semibold text-foreground">{favoriteNotes.length}</strong>
                                starred
                            </span>
                        </div>
                    </div>
                </header>

                {!introSeen && !phone ? <Intro onDismiss={dismissIntro} /> : null}

                <section aria-labelledby="start-keys-heading">
                    <h2 id="start-keys-heading" className="sr-only">
                        Start with one key
                    </h2>
                    <ul className="flex flex-wrap gap-2">
                        {START_ACTIONS.map(({ key, label, action }) => (
                            <li key={key}>
                                <Button
                                    type="button"
                                    theme="outlined"
                                    className="!min-h-11"
                                    aria-keyshortcuts={key}
                                    onClick={() => runStartKey({ kind: action } as StartKeyAction)}
                                >
                                    <kbd aria-hidden="true" className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                                        {key}
                                    </kbd>
                                    <span>{label}</span>
                                </Button>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-2 text-xs text-muted-foreground">
                        Close the note you are in with <kbd className="font-mono">{mapShortcutOS("Mod+W")}</kbd>. The
                        keys above work while nothing is selected.
                    </p>
                </section>

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem] xl:gap-8">
                    <section aria-labelledby="recent-notes-heading" className="min-w-0">
                        <div className="flex items-end justify-between gap-4">
                            <div>
                                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                    Your desk
                                </p>
                                <h2 id="recent-notes-heading" className="text-xl font-semibold text-foreground">
                                    Pick up where you left off
                                </h2>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    Recently changed notes, ready when you are.
                                </p>
                            </div>
                            <Link
                                to="/notes"
                                className="group flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                All notes
                                <ArrowRightIcon
                                    size={14}
                                    className="transition-transform group-hover:translate-x-0.5"
                                    aria-hidden="true"
                                />
                            </Link>
                        </div>
                        <div className="mt-4 overflow-hidden rounded-2xl border border-border/45 bg-card-background/70 shadow-sm shadow-background/10">
                            {recent.length > 0 ? (
                                <ul>
                                    {recent.map((note: Note, index) => (
                                        <RecentNoteRow key={note.id} note={note} number={index + 1} />
                                    ))}
                                </ul>
                            ) : (
                                <div className="flex min-h-40 flex-col justify-between gap-5 px-5 py-5 sm:flex-row sm:items-center">
                                    <div className="flex min-w-0 items-start gap-4">
                                        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                            <FileTextIcon size={20} aria-hidden="true" />
                                        </span>
                                        <div className="max-w-[32rem]">
                                            <p className="text-sm font-medium text-foreground">
                                                Start with one small thought.
                                            </p>
                                            <p className="mt-1 text-sm leading-6 text-muted-foreground">
                                                Create a note to get started.
                                            </p>
                                        </div>
                                    </div>
                                    <Button
                                        type="button"
                                        theme="outlined"
                                        size="small"
                                        onClick={createNewNote}
                                        className="w-full sm:w-auto"
                                    >
                                        Create a note
                                    </Button>
                                </div>
                            )}
                        </div>
                    </section>

                    <aside className="min-w-0">
                        <section
                            className="rounded-2xl border border-border/45 bg-card-background/70 p-4 shadow-sm shadow-background/10 sm:p-5"
                            aria-labelledby="starred-notes-heading"
                        >
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                        Keep close
                                    </p>
                                    <h2 id="starred-notes-heading" className="text-xl font-semibold text-foreground">
                                        Starred notes
                                    </h2>
                                </div>
                                {favorites.length > 0 ? (
                                    <button
                                        type="button"
                                        onClick={viewAllFavorites}
                                        className="inline-flex min-h-9 shrink-0 items-center gap-2 text-xs font-medium text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        <span>View all</span>
                                        <ArrowRightIcon size={14} aria-hidden="true" />
                                    </button>
                                ) : (
                                    <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                        <StarIcon size={17} aria-hidden="true" />
                                    </span>
                                )}
                            </div>
                            {favorites.length > 0 ? (
                                <ul className="mt-4 divide-y divide-border/35">
                                    {favorites.map((note) => (
                                        <li key={note.id}>
                                            <Link
                                                to={`/note/${note.id}`}
                                                className="group flex min-h-11 items-start gap-3 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                            >
                                                <StarIcon
                                                    size={13}
                                                    weight="fill"
                                                    className="mt-1 shrink-0 text-warn"
                                                    aria-hidden="true"
                                                />
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">
                                                        {note.title || "Untitled"}
                                                    </span>
                                                    <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground">
                                                        {getNotePreview(note)}
                                                    </span>
                                                </span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <div className="mt-4 rounded-xl border border-dashed border-border/55 bg-background/40 p-4">
                                    <p className="text-sm font-medium text-foreground">No starred notes yet</p>
                                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                                        Star a note to find it here next time.
                                    </p>
                                    <Link
                                        to="/notes"
                                        className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        Browse notes
                                        <ArrowRightIcon size={14} aria-hidden="true" />
                                    </Link>
                                </div>
                            )}
                        </section>
                    </aside>

                    <section
                        className="overflow-hidden rounded-2xl border border-border/45 bg-card-background/70 shadow-sm shadow-background/10 xl:col-span-2"
                        aria-labelledby="quick-actions-heading"
                    >
                        <div className="flex flex-col gap-1 border-b border-border/40 px-4 py-3 sm:flex-row sm:items-end sm:justify-between sm:px-5">
                            <div>
                                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                    Shortcuts
                                </p>
                                <h2 id="quick-actions-heading" className="mt-1 text-base font-semibold text-foreground">
                                    Keep your flow
                                </h2>
                            </div>
                            <p className="text-xs text-muted-foreground">Common actions, close at hand.</p>
                        </div>
                        <div className="grid md:grid-cols-3">
                            <ActionCard
                                title="Start writing"
                                description="Open a clean page."
                                icon={FilePlusIcon}
                                shortcut="⌘ N"
                                onClick={createNewNote}
                            />
                            <ActionCard
                                title="Find a note"
                                description="Search your notes."
                                icon={MagnifyingGlassIcon}
                                shortcut="⌘ K"
                                onClick={onSearch}
                            />
                            {supportsAI() && <ActionCard
                                title="Ask AI"
                                description="Bring in a second pair of eyes."
                                icon={RobotIcon}
                                shortcut={null}
                                onClick={openAiAssistant}
                            />}
                        </div>
                    </section>
                </div>
            </section>
        </div>
    );
}
