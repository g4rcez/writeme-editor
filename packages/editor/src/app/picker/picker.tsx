import { css, Input, Modal } from "@g4rcez/components";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
    type ChangeEvent,
    type FocusEvent,
    type JSX,
    type KeyboardEvent,
    lazy,
    Suspense,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from "react";
import { mapShortcutOS } from "@/app/elements/shortcut-items";
import type { LineSearchOptions } from "@/lib/line-search";
import { parseFilterWords } from "@/lib/note-filter-words";
import type { Note } from "@/store/note";
import { Highlight } from "./highlight";
import { renameNoteWithPrompt, toggleNoteFavorite, trashNoteWithConfirm } from "./note-actions";
import { openNotes } from "./open-note";
import { pickerDispatch, usePickerStore } from "./picker-store";
import { PICKER_SOURCE_ORDER, PICKER_SOURCES, PICKER_TAB_SOURCES } from "./sources";
import type { PickerEnv, PickerItem, PickerSource, StreamUpdate } from "./types";
import { usePickerEnv } from "./use-picker-env";

const PickerPreview = lazy(() => import("./picker-preview"));

const ROW_HEIGHT = 52;
const PAGE = 8;
const WIDE_QUERY = "(min-width: 900px)";

const subscribeWide = (listener: () => void): (() => void) => {
    const media = window.matchMedia(WIDE_QUERY);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
};
const isWide = (): boolean => typeof window.matchMedia === "function" && window.matchMedia(WIDE_QUERY).matches;

/** The row to select near `from`, going in `direction` first: titles of a group cannot be selected. */
function selectableIndex(items: ReadonlyArray<PickerItem>, from: number, direction: 1 | -1): number {
    if (!items[from]?.header) {return from;}
    for (let at = from + direction; at >= 0 && at < items.length; at += direction) {
        if (!items[at]!.header) {return at;}
    }
    for (let at = from - direction; at >= 0 && at < items.length; at -= direction) {
        if (!items[at]!.header) {return at;}
    }
    return from;
}

const IDLE_STREAM: StreamUpdate = { items: [], status: "idle" };

/** Runs the search of a source that finds its items over time, and stops the one before at every change. */
function useStreamedItems(
    source: PickerSource,
    open: boolean,
    query: string,
    env: PickerEnv,
    options: LineSearchOptions,
): StreamUpdate {
    const [update, setUpdate] = useState<StreamUpdate>(IDLE_STREAM);
    const envRef = useRef(env);
    envRef.current = env;

    useEffect(() => {
        if (!open || !source.stream) {
            setUpdate(IDLE_STREAM);
            return;
        }
        const controller = new AbortController();
        source.stream(query, envRef.current, options, controller.signal, setUpdate);
        return () => controller.abort();
    }, [open, source, query, options]);

    return update;
}

function Key({ children }: { children: string }): JSX.Element {
    return <kbd className="rounded border border-border px-1 font-mono text-[11px] text-foreground">{children}</kbd>;
}

const TEXT_OPTIONS: ReadonlyArray<{ option: keyof LineSearchOptions; label: string; name: string; key: string }> = [
    { option: "caseSensitive", label: "Aa", name: "Match case", key: "Alt+C" },
    { option: "wholeWord", label: "ab", name: "Whole word", key: "Alt+W" },
    { option: "regex", label: ".*", name: "Regular expression", key: "Alt+E" },
];

function textSearchMessage(update: StreamUpdate): string {
    if (update.status === "idle") {return "Type to search the text of your notes.";}
    if (update.status === "error") {return update.message ?? "The search failed.";}
    const { lines = 0, notes = 0 } = update.summary ?? {};
    const found = `${lines} ${lines === 1 ? "line" : "lines"} in ${notes} ${notes === 1 ? "note" : "notes"}`;
    const progress = update.status === "searching" ? `Searching… ${found}` : lines === 0 ? "No lines match." : found;
    return update.message && update.status === "done" ? `${progress}. ${update.message}` : progress;
}

/** What a text search is doing, and the switches that change what it matches. */
function TextSearchBar({
    update,
    options,
    onToggle,
}: {
    update: StreamUpdate;
    options: LineSearchOptions;
    onToggle: (option: keyof LineSearchOptions) => void;
}): JSX.Element {
    return (
        <div className="mt-2 flex items-center gap-2 text-xs">
            <p role={update.status === "error" ? "alert" : undefined} className={css("min-w-0 flex-1 truncate", update.status === "error" ? "text-danger" : "text-muted-foreground")}>
                {textSearchMessage(update)}
            </p>
            {TEXT_OPTIONS.map(({ option, label, name, key }) => (
                <button
                    key={option}
                    type="button"
                    title={`${name} (${mapShortcutOS(key)})`}
                    aria-label={name}
                    aria-pressed={options[option]}
                    onClick={() => onToggle(option)}
                    className={css(
                        "rounded border px-1.5 py-0.5 font-mono",
                        options[option] ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground",
                    )}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}

/**
 * One list for everything that can be opened: notes, recent notes, tabs and commands. It is all keyboard: the arrows
 * or Ctrl+J and Ctrl+K move, Enter opens, Ctrl/Cmd+Enter opens beside, Tab marks, Alt+Left and Alt+Right switch lists.
 */
export function Picker(): JSX.Element {
    const [state] = usePickerStore();
    const env = usePickerEnv(state.open, state.source, state.scope, state.refresh);
    const { navigate } = env.commandContext;
    const wide = useSyncExternalStore(subscribeWide, isWide, () => false);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const listId = useId();
    const source = PICKER_SOURCES[state.source];
    // Not deferred: Enter or Alt+F pressed right after typing must act on the list for what was typed.
    const streamed = useStreamedItems(source, state.open, state.query, env, state.textOptions);
    const syncItems = useMemo(
        () => (state.open && !source.stream ? source.items(state.query, env) : []),
        [state.open, source, state.query, env],
    );
    const items = source.stream ? streamed.items : syncItems;
    const highlight = state.source === "notes" || state.source === "recent" ? parseFilterWords(state.query).text : state.query;
    // A list without a button of its own shows as one more tab while it is open.
    const tabSources = PICKER_TAB_SOURCES.includes(state.source) ? PICKER_TAB_SOURCES : [...PICKER_TAB_SOURCES, state.source];
    const [selected, setSelected] = useState(0);
    const [marked, setMarked] = useState<ReadonlyArray<Note>>([]);
    const index = selectableIndex(items, Math.max(0, Math.min(selected, items.length - 1)), 1);
    const current: PickerItem | undefined = items[index];

    useEffect(() => {
        setSelected(0);
    }, [state.open, state.source]);
    // Marks follow the notes, not the search, so notes from different searches can be opened together.
    useEffect(() => {
        setMarked([]);
    }, [state.open, state.source]);
    const isMarked = (item: PickerItem): boolean => marked.some((note) => note.id === item.note?.id);

    const virtualizer = useVirtualizer({
        count: items.length,
        getScrollElement: () => listRef.current,
        estimateSize: () => ROW_HEIGHT,
        overscan: 8,
        initialRect: { width: 640, height: 420 },
    });
    useEffect(() => {
        if (items.length > 0) {virtualizer.scrollToIndex(index, { align: "auto" });}
    }, [index]);

    const move = (delta: number): void => {
        const target = Math.max(0, Math.min(items.length - 1, index + delta));
        const direction = delta < 0 ? -1 : 1;
        const found = selectableIndex(items, target, direction);
        // Moving past the last or first row of a list that ends with a title would land on it.
        setSelected(items[found]?.header ? index : found);
    };
    const cycleSource = (delta: number): void => {
        const at = PICKER_SOURCE_ORDER.indexOf(state.source);
        const next = PICKER_SOURCE_ORDER[(at + delta + PICKER_SOURCE_ORDER.length) % PICKER_SOURCE_ORDER.length];
        if (next) {pickerDispatch.setSource(next);}
    };
    const open = (item: PickerItem, split: boolean): void => {
        if (item.header) {return;}
        if (item.enter) {
            pickerDispatch.enterScope(item.enter);
            return;
        }
        if (item.keepOpen) {
            void item.run({ split });
            return;
        }
        pickerDispatch.close();
        if (!split && marked.length > 0) {
            void openNotes(marked.map((note) => note.id), navigate);
            return;
        }
        void item.run({ split });
    };
    const toggleMark = (): void => {
        const note = current?.note;
        if (!note) {return;}
        setMarked((previous) =>
            previous.some((item) => item.id === note.id) ? previous.filter((item) => item.id !== note.id) : [...previous, note],
        );
        move(1);
    };

    // The row goes back to the top as the user types, in the same update as the new list.
    const onQueryChange = (event: ChangeEvent<HTMLInputElement>): void => {
        setSelected(0);
        pickerDispatch.setQuery(event.target.value);
    };

    // A note editor that finishes loading focuses itself, even behind an open dialog. Keys typed after that would
    // go to the note, so focus comes back to the field. Moving to something inside the dialog is fine.
    const keepFocus = (event: FocusEvent<HTMLInputElement>): void => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.closest('[role="dialog"]')?.contains(next)) {return;}
        requestAnimationFrame(() => {
            if (usePickerStore.getState().open) {inputRef.current?.focus();}
        });
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
        if (event.nativeEvent.isComposing) {return;}
        const handled = (): void => {
            event.preventDefault();
            event.stopPropagation();
        };
        const control = event.ctrlKey && !event.metaKey && !event.altKey;
        const alt = event.altKey && !event.ctrlKey && !event.metaKey;
        if (event.key === "ArrowDown" || (control && (event.key === "j" || event.key === "n"))) {
            handled();
            move(1);
        } else if (event.key === "ArrowUp" || (control && (event.key === "k" || event.key === "p"))) {
            handled();
            move(-1);
        } else if (event.key === "PageDown") {
            handled();
            move(PAGE);
        } else if (event.key === "PageUp") {
            handled();
            move(-PAGE);
        } else if (event.key === "Enter" && current) {
            handled();
            open(current, event.ctrlKey || event.metaKey);
        } else if (event.key === "Tab" && !event.shiftKey) {
            handled();
            toggleMark();
        } else if (alt && event.key === "ArrowRight") {
            handled();
            cycleSource(1);
        } else if (alt && event.key === "ArrowLeft") {
            handled();
            cycleSource(-1);
        } else if (event.key === "Backspace" && !alt && state.query === "" && state.scope) {
            handled();
            pickerDispatch.leaveScope();
        } else if (alt && current?.actions?.some((action) => action.code === event.code)) {
            handled();
            void current.actions.find((action) => action.code === event.code)?.run();
        } else if (alt && source.stream && (event.code === "KeyC" || event.code === "KeyW" || event.code === "KeyE")) {
            handled();
            pickerDispatch.toggleTextOption(
                event.code === "KeyC" ? "caseSensitive" : event.code === "KeyW" ? "wholeWord" : "regex",
            );
        } else if (alt && current?.note && !current.actions) {
            const note = current.note;
            if (event.code === "KeyF") {
                handled();
                void toggleNoteFavorite(note);
            } else if (event.code === "KeyR") {
                handled();
                pickerDispatch.close();
                renameNoteWithPrompt(note);
            } else if (event.key === "Backspace" || event.key === "Delete") {
                handled();
                pickerDispatch.close();
                trashNoteWithConfirm(note);
            }
        }
    };

    return (
        <Modal
            ariaTitle={source.dialogName}
            open={state.open}
            animated={false}
            closable={false}
            initialFocus={inputRef}
            className="max-w-5xl focus-visible:!outline-none focus-visible:!ring-0"
            bodyClassName="overflow-hidden bg-background !p-0"
            onChange={(next) => {
                if (!next) {pickerDispatch.close();}
            }}
        >
            {/* The dialog stops at 560px or 75vh, whichever is less, and has its own padding: the picker must be shorter. */}
            <div className="flex h-[min(64vh,31rem)] min-h-72 flex-col">
                <div className="shrink-0 border-b border-floating-border p-3">
                    <div role="group" aria-label="Search in" className="mb-2 flex flex-wrap items-center gap-1">
                        {tabSources.map((id) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={id === state.source}
                                onClick={() => {
                                    pickerDispatch.setSource(id);
                                    inputRef.current?.focus();
                                }}
                                className={css(
                                    "rounded px-2 py-1 text-xs",
                                    id === state.source
                                        ? "bg-primary/15 font-medium text-primary"
                                        : "text-muted-foreground hover:bg-muted/50",
                                )}
                            >
                                {PICKER_SOURCES[id].label}
                            </button>
                        ))}
                    </div>
                    {state.scope ? (
                        <button
                            type="button"
                            title="Back to the whole list (Backspace on an empty search)"
                            onClick={() => {
                                pickerDispatch.leaveScope();
                                inputRef.current?.focus();
                            }}
                            className="mb-2 mr-1 rounded bg-muted px-2 py-0.5 text-xs text-foreground"
                        >
                            {state.scope.label} ✕
                        </button>
                    ) : null}
                    <Input
                        hiddenLabel
                        ref={inputRef}
                        role="combobox"
                        aria-expanded
                        value={state.query}
                        aria-autocomplete="list"
                        aria-controls={listId}
                        title={source.label}
                        aria-label={`Search ${source.label.toLowerCase()}`}
                        placeholder={source.placeholder}
                        aria-activedescendant={current ? `${listId}-${index}` : undefined}
                        onBlur={keepFocus}
                        onKeyDown={onKeyDown}
                        onChange={onQueryChange}
                    />
                    <p className="sr-only" role="status" aria-live="polite">
                        {items.filter((item) => !item.header).length} results
                    </p>
                    {source.stream ? (
                        <TextSearchBar
                            update={streamed}
                            options={state.textOptions}
                            onToggle={pickerDispatch.toggleTextOption}
                        />
                    ) : null}
                </div>
                <div className="flex min-h-0 flex-1">
                    <div
                        id={listId}
                        ref={listRef}
                        role="listbox"
                        aria-label={`${source.label} results`}
                        className="min-w-0 flex-1 overflow-y-auto"
                    >
                        {items.length === 0 ? (
                            source.stream ? null : (
                                <p className="px-4 py-6 text-sm text-muted-foreground">
                                    {source.empty?.(state.query, env) ?? "Nothing matches."}
                                </p>
                            )
                        ) : (
                            <div style={{ height: virtualizer.getTotalSize() }} className="relative w-full">
                                {virtualizer.getVirtualItems().map((row) => {
                                    const item = items[row.index]!;
                                    const isSelected = row.index === index;
                                    if (item.header) {
                                        return (
                                            <div
                                                key={item.id}
                                                role="presentation"
                                                style={{ height: row.size, transform: `translateY(${row.start}px)` }}
                                                className="absolute left-0 top-0 flex w-full items-end gap-3 px-4 pb-1"
                                            >
                                                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                                                    {item.title}
                                                    {item.subtitle ? (
                                                        <span className="ml-2 font-normal text-muted-foreground">{item.subtitle}</span>
                                                    ) : null}
                                                </span>
                                                {item.tag ? <span className="text-xs text-muted-foreground">{item.tag}</span> : null}
                                            </div>
                                        );
                                    }
                                    return (
                                        <div
                                            role="option"
                                            tabIndex={-1}
                                            key={item.id}
                                            id={`${listId}-${row.index}`}
                                            aria-selected={isSelected}
                                            style={{
                                                height: row.size,
                                                transform: `translateY(${row.start}px)`,
                                                paddingLeft: item.indent ? 16 + item.indent * 14 : undefined,
                                            }}
                                            onClick={() => open(item, false)}
                                            onMouseMove={() => !isSelected && setSelected(row.index)}
                                            className={css(
                                                "absolute left-0 top-0 flex w-full cursor-pointer items-center gap-3 px-4",
                                                isSelected ? "bg-primary/10" : "hover:bg-muted/30",
                                            )}
                                        >
                                            <span aria-hidden="true" className="w-3 text-primary">
                                                {isMarked(item) ? "●" : ""}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm text-foreground">
                                                    <Highlight text={item.title} query={highlight} ranges={item.highlight} />
                                                </span>
                                                {item.subtitle ? (
                                                    <span className="block truncate text-xs text-muted-foreground">
                                                        {item.subtitle}
                                                    </span>
                                                ) : null}
                                            </span>
                                            {item.shortcut ? (
                                                <span className="font-mono text-xs text-muted-foreground">{item.shortcut}</span>
                                            ) : null}
                                            {item.tag ? (
                                                <span className="shrink-0 text-xs text-muted-foreground">{item.tag}</span>
                                            ) : null}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    {wide && current?.note ? (
                        <aside className="hidden w-[45%] min-w-0 border-l border-floating-border md:block">
                            <Suspense fallback={null}>
                                <PickerPreview note={current.note} line={current.hit?.line} />
                            </Suspense>
                        </aside>
                    ) : null}
                </div>
                <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-floating-border px-4 py-2 text-xs text-muted-foreground">
                    <span>
                        <Key>↑</Key> <Key>↓</Key> move
                    </span>
                    <span>
                        <Key>Enter</Key> open
                    </span>
                    <span>
                        <Key>{mapShortcutOS("Mod+Enter")}</Key> beside
                    </span>
                    <span>
                        <Key>Tab</Key> mark
                    </span>
                    <span>
                        <Key>{mapShortcutOS("Alt+←")}</Key> <Key>{mapShortcutOS("Alt+→")}</Key> list
                    </span>
                    {current?.actions
                        ? current.actions.map((action) => (
                              <span key={action.id}>
                                  <Key>{mapShortcutOS(action.key)}</Key> {action.label}
                              </span>
                          ))
                        : null}
                    {current?.note && !current.actions ? (
                        <span>
                            <Key>{mapShortcutOS("Alt+F")}</Key> {current.note.favorite ? "unstar" : "star"}{" "}
                            <Key>{mapShortcutOS("Alt+R")}</Key> rename <Key>{mapShortcutOS("Alt+⌫")}</Key> trash
                        </span>
                    ) : null}
                    {current?.enter ? (
                        <span>
                            <Key>Enter</Key> opens the list
                        </span>
                    ) : null}
                    <span>
                        <Key>Esc</Key> close
                    </span>
                </footer>
            </div>
        </Modal>
    );
}
