import { Input, Tooltip } from "@g4rcez/components";
import { SortAscendingIcon } from "@phosphor-icons/react";
import { CalendarIcon } from "@phosphor-icons/react/dist/csr/Calendar";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react/dist/csr/ClockCounterClockwise";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import { StarIcon } from "@phosphor-icons/react/dist/csr/Star";
import { TrashIcon } from "@phosphor-icons/react/dist/csr/Trash";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { NoteWithTags } from "@/app/hooks/use-note-list";
import { useLayoutStore } from "@/app/contexts/layout-context";
import { useSidebarNotes } from "@/app/hooks/use-sidebar-notes";
import { notificationRef } from "@/app/notification-ref";
import { renameNoteWithPrompt, trashNoteWithConfirm } from "@/app/picker/note-actions";
import { Dates } from "@/lib/dates";
import { globalDispatch, useGlobalStore } from "@/store/global.store";
import { Note } from "@/store/note";
import { repositories } from "@/store/repositories";
import { useNoteContents } from "@/lib/note-contents";
import { isNoteStub } from "@/store/note";
import { handleListFilterKeys, LIST_FILTER_PROPS } from "../list-filter-keys";

type NoteItemProps = {
    note: NoteWithTags;
    isActive: boolean;
    onClick: () => void;
    onToggleFavorite: (e: React.MouseEvent) => void;
    favoritePending?: boolean;
    onDelete?: (e: React.MouseEvent) => void;
    extra?: React.ReactNode;
};

const NoteItem = ({
    note,
    isActive,
    onClick,
    onToggleFavorite,
    favoritePending = false,
    onDelete,
    extra,
}: NoteItemProps) => {
    const itemRef = useRef<HTMLLIElement>(null);
    useEffect(() => {
        if (isActive && itemRef.current) {
            itemRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
    }, [isActive]);

    const onRowKeyDown = (event: React.KeyboardEvent): void => {
        if (event.key === "F2") {renameNoteWithPrompt(note);}
        else if (event.key === "Delete" || event.key === "Backspace") {trashNoteWithConfirm(note);}
        else {return;}
        event.preventDefault();
    };

    const createdTime = note.createdAt.getTime();
    const updatedTime = note.updatedAt.getTime();
    const wasEdited = Math.abs(updatedTime - createdTime) > 60_000;

    return (
        <li
            ref={itemRef}
            className={`group relative min-h-16 shrink-0 border-l-2 transition-[background-color,border-color] hover:bg-muted/30 ${
                isActive ? "border-primary bg-primary/10" : "border-transparent"
            }`}
        >
            <div className="flex items-start gap-2 px-3 py-3">
                <button
                    type="button"
                    data-note-row={note.id}
                    onKeyDown={onRowKeyDown}
                    aria-current={isActive ? "page" : undefined}
                    onClick={onClick}
                    className="min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                    <h3
                        className={`mb-1 line-clamp-1 text-sm font-medium ${
                            isActive ? "text-primary" : "text-foreground"
                        }`}
                    >
                        {note.title || "Untitled"}
                    </h3>
                    <p className="mb-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {note.description ||
                            note.content.slice(0, 150).replaceAll(/[#*`]/g, "") ||
                            (isNoteStub(note) ? "Loading preview…" : "No content")}
                    </p>
                    {note.tags.length > 0 && (
                        <div className="mb-1.5 flex flex-wrap gap-1">
                            {note.tags.map((tag) => (
                                <span key={tag} className="rounded-none bg-primary/5 px-1 text-[10px] text-primary/70">
                                    #{tag}
                                </span>
                            ))}
                        </div>
                    )}
                    <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground/60">
                        <span>{Dates.yearMonthDay(note.createdAt)}</span>
                        {wasEdited ? (
                            <span className="text-muted-foreground/40">
                                edited {Dates.yearMonthDay(note.updatedAt)}
                            </span>
                        ) : null}
                    </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                    {extra}
                    <button
                        type="button"
                        aria-label={
                            note.favorite ? `Unstar ${note.title || "Untitled"}` : `Star ${note.title || "Untitled"}`
                        }
                        aria-pressed={note.favorite}
                        title={note.favorite ? "Remove from favorites" : "Add to favorites"}
                        disabled={favoritePending}
                        onClick={onToggleFavorite}
                        className={`flex size-8 items-center justify-center rounded-none transition-[background-color,color,opacity] hover:bg-background/80 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait ${
                            note.favorite
                                ? "text-warn opacity-100"
                                : "text-muted-foreground/75 opacity-100 group-hover:text-muted-foreground"
                        }`}
                    >
                        <StarIcon aria-hidden="true" className={`size-3 ${note.favorite ? "fill-current" : ""}`} />
                    </button>
                    {onDelete ? (
                        <button
                            type="button"
                            aria-label={`Delete ${note.title || "Untitled"}`}
                            onClick={onDelete}
                            className="flex size-7 items-center justify-center rounded-none text-muted-foreground opacity-0 transition-[background-color,color,opacity] hover:bg-background/80 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <TrashIcon aria-hidden="true" className="size-3" />
                        </button>
                    ) : null}
                </div>
            </div>
        </li>
    );
};

/** The arrows move between the notes without opening them, so F2 and Delete keep acting on the list. Enter opens one. */
function moveRowFocus(event: React.KeyboardEvent<HTMLUListElement>): void {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {return;}
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-note-row]"));
    const index = rows.indexOf(event.target as HTMLElement);
    if (index === -1) {return;}
    event.preventDefault();
    rows[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
}

const NoteListItems = (props: {
    notes: Array<NoteWithTags>;
    onCreateNewNote: () => void;
    activeNoteId: string | undefined;
}) => {
    const navigate = useNavigate();
    const [pendingFavoriteIds, setPendingFavoriteIds] = useState<Set<string>>(() => new Set());
    // each row shows the start of its note
    useNoteContents(props.notes.map((note) => note.id));
    const toggleFavorite = async (e: React.MouseEvent, note: NoteWithTags) => {
        e.stopPropagation();
        if (pendingFavoriteIds.has(note.id)) {return;}
        setPendingFavoriteIds((ids) => new Set(ids).add(note.id));
        const originalNote = Note.parse(note);
        const updatedNote = Note.parse(note);
        updatedNote.favorite = !note.favorite;
        globalDispatch.syncNoteFromRepository(updatedNote);
        try {
            await repositories.notes.update(note.id, updatedNote);
        } catch (error) {
            globalDispatch.syncNoteFromRepository(originalNote);
            notificationRef.current?.(
                <span>{error instanceof Error ? error.message : "Failed to update favorites"}</span>,
                { theme: "danger", closable: true, timeout: 4000 },
            );
        } finally {
            setPendingFavoriteIds((ids) => {
                const nextIds = new Set(ids);
                nextIds.delete(note.id);
                return nextIds;
            });
        }
    };

    const handleDelete = async (e: React.MouseEvent, note: NoteWithTags) => {
        e.stopPropagation();
        await globalDispatch.deleteNote(note.id);
        const notify = notificationRef.current;
        if (notify) {
            const closeRef = { current: () => {} };
            const { close } = notify(
                <div className="flex items-center gap-2">
                    <span>"{note.title}" moved to Trash.</span>
                    <button
                        type="button"
                        className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-70"
                        onClick={() => {
                            closeRef.current();
                            globalDispatch.restoreNote(note.id);
                        }}
                    >
                        Undo
                    </button>
                </div>,
                {
                    theme: "info",
                    closable: true,
                    id: `trash:${note.id}`,
                    timeout: 8000,
                },
            );
            closeRef.current = close;
        }
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0 border-b border-border/40 bg-card-background px-2 py-2">
                <button
                    type="button"
                    onClick={props.onCreateNewNote}
                    className="flex min-h-8 w-full items-center gap-2 rounded-none px-2 text-sm text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <PlusIcon className="size-4" aria-hidden="true" />
                    <span>New note</span>
                </button>
            </div>
            <ul onKeyDown={moveRowFocus} className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-hide" aria-label="Notes">
                {props.notes.map((note) => (
                    <NoteItem
                        note={note}
                        key={note.id}
                        isActive={note.id === props.activeNoteId}
                        onClick={() => navigate(`/note/${note.id}`)}
                        onToggleFavorite={(e) => toggleFavorite(e, note)}
                        favoritePending={pendingFavoriteIds.has(note.id)}
                        onDelete={(e) => handleDelete(e, note)}
                    />
                ))}
            </ul>
        </div>
    );
};

/** The name of the folder a workspace lives in, or "Local" for notes kept in the app. */
const workspaceName = (directory: string | null): string =>
    directory?.split(/[\\/]/u).filter(Boolean).at(-1) ?? "Local";

type SortBy = "updatedAt" | "createdAt" | "alphabetical";

export const NoteListSidebar = () => {
    const [state, layoutDispatch] = useLayoutStore();
    const [globalState] = useGlobalStore();
    const [sortBy, setSortBy] = useState<SortBy>("createdAt");
    const { notes, loading } = useSidebarNotes({ sortBy });
    const params = useParams();
    const activeNoteId = params.noteId;

    const onSearch = (e: React.ChangeEvent<HTMLInputElement>) => layoutDispatch.setSearch(e.target.value);

    const createNewNote = () => globalDispatch.setCreateNoteDialog({ isOpen: true, type: "note" });

    if (loading) {
        return (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                    <div className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    <span>Loading notes…</span>
                </div>
            </div>
        );
    }

    const query = state.searchQuery.trim();
    const hasNotes = globalState.notes.some((note) => note.noteType === "note");

    return (
        <div
            className="flex h-full min-h-0 flex-col bg-background"
            onKeyDown={(event) => handleListFilterKeys(event, () => layoutDispatch.setSearch(""))}
        >
            <div className="flex h-10 items-center justify-between gap-2 border-b border-border/40 px-3">
                <span
                    className="min-w-0 truncate text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground"
                    title={globalState.directory ?? "Local notes"}
                >
                    Notes · {workspaceName(globalState.directory)}
                </span>
                <div className="flex gap-1 items-center">
                    <button
                        type="button"
                        aria-label="Create a note"
                        title="Create a note"
                        onClick={createNewNote}
                        className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <PlusIcon className="size-3.5" aria-hidden="true" />
                    </button>
                    <Tooltip
                        placement="bottom"
                        title={
                            <button
                                type="button"
                                aria-label="Sort by created date"
                                aria-pressed={sortBy === "createdAt"}
                                title="Sort by created date"
                                onClick={() => setSortBy("createdAt")}
                                className={`p-1 rounded-none transition-colors ${sortBy === "createdAt" ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                <CalendarIcon className="size-3.5" aria-hidden="true" />
                            </button>
                        }
                    >
                        Created date
                    </Tooltip>
                    <Tooltip
                        placement="bottom"
                        title={
                            <button
                                type="button"
                                aria-label="Sort by last edited"
                                aria-pressed={sortBy === "updatedAt"}
                                title="Sort by last edited"
                                onClick={() => setSortBy("updatedAt")}
                                className={`p-1 rounded-none transition-colors ${sortBy === "updatedAt" ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                <ClockCounterClockwiseIcon className="size-3.5" aria-hidden="true" />
                            </button>
                        }
                    >
                        Last edited
                    </Tooltip>
                    <Tooltip
                        placement="bottom"
                        title={
                            <button
                                type="button"
                                aria-label="Sort alphabetically"
                                aria-pressed={sortBy === "alphabetical"}
                                title="Sort alphabetically"
                                onClick={() => setSortBy("alphabetical")}
                                className={`p-1 rounded-none transition-colors font-bold leading-none ${sortBy === "alphabetical" ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                <SortAscendingIcon aria-hidden="true" />
                            </button>
                        }
                    >
                        Alphabetical
                    </Tooltip>
                </div>
            </div>
            <div className="px-1 py-2">
                <Input
                    {...LIST_FILTER_PROPS}
                    optionalText=" "
                    onChange={onSearch}
                    placeholder="Search notes…"
                    value={state.searchQuery}
                    right={<MagnifyingGlassIcon className="size-4 text-muted-foreground" />}
                />
            </div>
            {notes.length === 0 ? (
                <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-5 py-6 text-center text-sm text-muted-foreground">
                    <span className="flex size-9 items-center justify-center rounded-none bg-muted/50 text-muted-foreground">
                        <MagnifyingGlassIcon size={17} aria-hidden="true" />
                    </span>
                    <div>
                        <p className="font-medium text-foreground">
                            {query || hasNotes ? "No matching notes" : "No notes yet"}
                        </p>
                        <p className="mt-1 text-xs leading-5">
                            {query || hasNotes
                                ? "Try a different search or clear the filter."
                                : "Create a note and your workspace will appear here."}
                        </p>
                    </div>
                    {query || hasNotes ? (
                        <button
                            type="button"
                            onClick={() => layoutDispatch.setSearch("")}
                            className="min-h-9 rounded-none border border-border/50 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            Clear search
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={createNewNote}
                            className="flex min-h-9 items-center gap-2 rounded-none border border-border/50 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <PlusIcon className="size-4" aria-hidden="true" />
                            <span>Create first note</span>
                        </button>
                    )}
                </div>
            ) : (
                <NoteListItems notes={notes} activeNoteId={activeNoteId} onCreateNewNote={createNewNote} />
            )}
        </div>
    );
};
