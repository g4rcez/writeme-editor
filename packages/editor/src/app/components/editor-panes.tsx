import { Button } from "@g4rcez/components";
import { FileTextIcon } from "@phosphor-icons/react/dist/csr/FileText";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { motion } from "motion/react";
import { type JSX, useEffect, useRef, useState } from "react";
import {
    Group,
    type GroupImperativeHandle,
    Panel,
    type PanelImperativeHandle,
    Separator,
} from "react-resizable-panels";
import type { EditorLayout, EditorTabDrag, EditorDropSide } from "@/lib/editor-tab-drag";
import { onNotePageAction } from "@/lib/note-page-actions";
import type { Note } from "@/store/note";
import type { EditorMode } from "../editor";
import type { EditorPane, EditorPaneState } from "../hooks/use-editor-panes";
import { Editor } from "../editor";
import { useMotionTabDrop } from "../hooks/use-motion-tab-drop";
import { EditorDropTarget } from "./editor-drop-target";
import { MotionEditorTab } from "./motion-editor-tab";

const SPLIT_RESIZE_STEP = 10;

const editorGroupActionClassName =
    "writeme-editor-group-action flex size-8 shrink-0 items-center justify-center rounded text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default disabled:opacity-50 [@media(max-width:40rem)]:size-11";

type EditorPanesProps = {
    state: EditorPaneState;
    notes: ReadonlyArray<Note>;
    currentNote: Note;
    editorMode: EditorMode;
    vimMode: boolean;
    onActivate: (paneId: string) => void;
    onSelectNote: (paneId: string, noteId: string) => void;
    onRemove: (paneId: string) => void;
    onDropTab?: (
        tab: EditorTabDrag,
        side: EditorDropSide,
        copy: boolean,
        paneId?: string,
        beforeNoteId?: string,
    ) => void;
    onCloseTab?: (paneId: string, noteId: string) => void;
};

function getPaneNote(pane: EditorPane, notes: ReadonlyArray<Note>, currentNote: Note): Note {
    if (pane.noteId === currentNote.id) {return currentNote;}
    return notes.find((note) => note.id === pane.noteId) ?? currentNote;
}

export function EditorPanes({
    state,
    notes,
    currentNote,
    editorMode,
    vimMode,
    onActivate,
    onSelectNote,
    onRemove,
    onDropTab,
    onCloseTab,
}: EditorPanesProps): JSX.Element {
    const containerRef = useRef<HTMLElement>(null);
    const groupRefs = useRef(new Map<string, GroupImperativeHandle>());
    const panelRefs = useRef(new Map<string, PanelImperativeHandle>());
    const [orientation, setOrientation] = useState<"horizontal" | "vertical">("horizontal");

    useEffect(() => {
        const container = containerRef.current;
        if (!container) {return;}
        const updateOrientation = (): void => {
            setOrientation(
                container.getBoundingClientRect().width < state.panes.length * 320 ? "vertical" : "horizontal",
            );
        };
        const observer = new ResizeObserver(updateOrientation);
        updateOrientation();
        observer.observe(container);
        return () => observer.disconnect();
    }, [state.panes.length]);

    const resetLayout = (): void => {
        for (const group of groupRefs.current.values()) {
            const ids = Object.keys(group.getLayout());
            group.setLayout(Object.fromEntries(ids.map((id) => [id, 100 / ids.length])));
        }
    };

    const activePaneId = state.activePaneId;
    useEffect(
        () =>
            onNotePageAction((action) => {
                if (action === "split-equal") {resetLayout();}
                if (action !== "split-grow" && action !== "split-shrink") {return;}
                const panel = panelRefs.current.get(activePaneId);
                if (!panel) {return;}
                const change = action === "split-grow" ? SPLIT_RESIZE_STEP : -SPLIT_RESIZE_STEP;
                panel.resize(`${panel.getSize().asPercentage + change}%`);
            }),
        [activePaneId],
    );

    const registerPanel = (paneId: string, handle: PanelImperativeHandle | null): void => {
        if (handle) {panelRefs.current.set(paneId, handle);}
        else {panelRefs.current.delete(paneId);}
    };

    const renderLayout = (layout: EditorLayout, count: number): JSX.Element => {
        if (layout.type === "pane") {
            const index = state.panes.findIndex((pane) => pane.id === layout.id);
            const pane = state.panes[index]!;
            const panel = (
                <PaneContent
                    key={pane.id}
                    pane={pane}
                    index={index}
                    note={getPaneNote(pane, notes, currentNote)}
                    active={pane.id === state.activePaneId}
                    editorMode={editorMode}
                    vimMode={vimMode}
                    paneCount={state.panes.length}
                    siblingCount={count}
                    notes={notes}
                    onDropTab={onDropTab}
                    onCloseTab={onCloseTab}
                    onActivate={onActivate}
                    onSelectNote={onSelectNote}
                    onRemove={onRemove}
                    registerPanel={registerPanel}
                />
            );
            return panel;
        }
        return (
            <Group
                key={layout.id}
                groupRef={(handle) => {
                    if (handle) {groupRefs.current.set(layout.id, handle);}
                    else {groupRefs.current.delete(layout.id);}
                }}
                orientation={layout.orientation}
                className="h-full min-h-0 min-w-0 flex-1 overflow-hidden"
            >
                {layout.children.flatMap((child, index) => {
                    const content =
                        child.type === "pane" ? (
                            renderLayout(child, layout.children.length)
                        ) : (
                            <Panel
                                key={child.id}
                                id={child.id}
                                defaultSize={`${100 / layout.children.length}%`}
                                minSize="10%"
                                className="min-h-0 min-w-0 overflow-hidden"
                            >
                                {renderLayout(child, child.children.length)}
                            </Panel>
                        );
                    return index
                        ? [
                              <Separator
                                  key={`${child.id}:separator`}
                                  aria-label={`Resize editor groups ${index} and ${index + 1}`}
                                  className="writeme-editor-group-separator shrink-0 bg-border/60 hover:bg-primary focus-visible:bg-primary print:hidden aria-[orientation=vertical]:w-1 aria-[orientation=vertical]:cursor-col-resize aria-[orientation=horizontal]:h-1 aria-[orientation=horizontal]:cursor-row-resize"
                                  onDoubleClick={resetLayout}
                              />,
                              content,
                          ]
                        : [content];
                })}
            </Group>
        );
    };
    const layout: EditorLayout = state.layout ?? {
        type: "split",
        id: "root",
        orientation,
        children: state.panes.map((pane) => ({ type: "pane", id: pane.id })),
    };
    return (
        <section ref={containerRef} aria-label="Editor groups" className="writeme-editor-panes">
            {layout.type === "pane" ? (
                <Group orientation="horizontal" className="min-h-0 flex-1">
                    {renderLayout(layout, 1)}
                </Group>
            ) : (
                renderLayout(layout, layout.children.length)
            )}
        </section>
    );
}

type PaneContentProps = {
    pane: EditorPane;
    index: number;
    note: Note;
    active: boolean;
    editorMode: EditorMode;
    vimMode: boolean;
    paneCount: number;
    siblingCount: number;
    notes: ReadonlyArray<Note>;
    onDropTab: EditorPanesProps["onDropTab"];
    onCloseTab: EditorPanesProps["onCloseTab"];
    onActivate: (paneId: string) => void;
    onSelectNote: (paneId: string, noteId: string) => void;
    onRemove: (paneId: string) => void;
    registerPanel: (paneId: string, handle: PanelImperativeHandle | null) => void;
};

function PaneContent({
    pane,
    index,
    note,
    active,
    editorMode,
    vimMode,
    paneCount,
    siblingCount,
    notes,
    onDropTab,
    onCloseTab,
    onActivate,
    onSelectNote,
    onRemove,
    registerPanel,
}: PaneContentProps): JSX.Element {
    const tabListRef = useMotionTabDrop({ drop: ({ tab, copy }) => onDropTab?.(tab, "center", copy, pane.id) });
    // A split with one note has no header: the tab bar names it and the outline says which split is active.
    const hasTabStrip = (pane.noteIds ?? [pane.noteId]).length > 1;

    return (
        <Panel
            id={pane.id}
            panelRef={(handle) => registerPanel(pane.id, handle)}
            defaultSize={`${100 / siblingCount}%`}
            minSize="10%"
            className="min-h-0 min-w-0 overflow-hidden"
        >
            <section
                aria-label={`Editor group ${index + 1}`}
                aria-current={active ? "true" : undefined}
                data-active={active}
                data-editor-pane-id={pane.id}
                data-note-title={note.title}
                className="writeme-editor-group group/editor relative flex h-full min-h-0 min-w-0 flex-col data-[active=true]:outline data-[active=true]:-outline-offset-1 data-[active=true]:outline-primary/70"
                onFocusCapture={() => onActivate(pane.id)}
                onPointerDownCapture={() => onActivate(pane.id)}
            >
                {hasTabStrip ? (
                    <header className="writeme-editor-group-header flex h-10 min-w-0 shrink-0 items-center justify-between border-b border-t-2 border-b-border/60 border-t-transparent bg-card-background group-data-[active=true]/editor:border-t-primary print:hidden [@media(max-width:40rem)]:h-11">
                        <motion.div
                            layoutScroll
                            role="tablist"
                            tabIndex={-1}
                            aria-label={`Tabs in editor group ${index + 1}`}
                            className="writeme-editor-group-tabs flex min-w-0 flex-1 overflow-x-auto"
                            ref={tabListRef}
                            data-editor-tab-drop-target
                        >
                            {(pane.noteIds ?? [pane.noteId]).map((id) => {
                                const tabNote = id === note.id ? note : notes.find((item) => item.id === id);
                                if (!tabNote) {return null;}
                                return (
                                    <MotionEditorTab
                                        key={id}
                                        className="relative flex shrink-0 items-center"
                                        tab={{ noteId: id, paneId: pane.id }}
                                        title={tabNote.title}
                                        onDropTab={({ tab, x, copy }, rect) => {
                                            const ids = pane.noteIds ?? [pane.noteId];
                                            const beforeId =
                                                x <= rect.left + rect.width / 2 ? id : ids[ids.indexOf(id) + 1];
                                            onDropTab?.(tab, "center", copy, pane.id, beforeId);
                                        }}
                                    >
                                        <button
                                            type="button"
                                            role="tab"
                                            aria-selected={id === pane.noteId}
                                            tabIndex={id === pane.noteId ? 0 : -1}
                                            className="writeme-editor-group-note-tab flex h-10 shrink-0 items-center gap-1 border-r border-border/60 px-2 text-sm text-foreground aria-selected:border-t-2 aria-selected:border-t-primary aria-selected:bg-background"
                                            draggable={false}
                                            onClick={() => onSelectNote(pane.id, id)}
                                            onKeyDown={(event) => {
                                                const ids = pane.noteIds ?? [pane.noteId];
                                                const current = ids.indexOf(id);
                                                const next =
                                                    event.key === "ArrowRight"
                                                        ? ids[(current + 1) % ids.length]
                                                        : event.key === "ArrowLeft"
                                                          ? ids[(current + ids.length - 1) % ids.length]
                                                          : event.key === "Home"
                                                            ? ids[0]
                                                            : event.key === "End"
                                                              ? ids.at(-1)
                                                              : undefined;
                                                if (!next) {return;}
                                                event.preventDefault();
                                                onSelectNote(pane.id, next);
                                                const buttons = event.currentTarget
                                                    .closest('[role="tablist"]')
                                                    ?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
                                                buttons?.[ids.indexOf(next)]?.focus();
                                            }}
                                        >
                                            <FileTextIcon size={16} aria-hidden="true" />
                                            {tabNote.title}
                                        </button>
                                        <button
                                            type="button"
                                            className={editorGroupActionClassName}
                                            aria-label={`Close ${tabNote.title} in group ${index + 1}`}
                                            onClick={() => onCloseTab?.(pane.id, id)}
                                        >
                                            <XIcon size={14} aria-hidden="true" />
                                        </button>
                                    </MotionEditorTab>
                                );
                            })}
                        </motion.div>
                        <Button
                            type="button"
                            size="tiny"
                            theme="ghost-muted"
                            className={editorGroupActionClassName}
                            disabled={paneCount <= 1}
                            aria-label={`Close pane ${index + 1}`}
                            title={paneCount > 1 ? "Close editor group" : "At least one editor must remain open"}
                            onClick={() => onRemove(pane.id)}
                        >
                            <XIcon aria-hidden="true" size={16} />
                        </Button>
                    </header>
                ) : (
                    <Button
                        type="button"
                        size="tiny"
                        theme="ghost-muted"
                        className={`${editorGroupActionClassName} writeme-editor-group-close absolute top-1 right-1 z-10 bg-background/80 opacity-0 transition-opacity focus-visible:opacity-100 group-hover/editor:opacity-100 print:hidden`}
                        disabled={paneCount <= 1}
                        aria-label={`Close pane ${index + 1}`}
                        title={paneCount > 1 ? "Close editor group" : "At least one editor must remain open"}
                        onClick={() => onRemove(pane.id)}
                    >
                        <XIcon aria-hidden="true" size={16} />
                    </Button>
                )}
                <EditorDropTarget onDropTab={(tab, side, copy) => onDropTab?.(tab, side, copy, pane.id)}>
                    <div className="writeme-editor-group-scroll-container min-h-0 flex-1 overflow-auto overscroll-contain px-4 [scroll-padding-block-end:5rem] print:overflow-visible">
                        <Editor
                            id={pane.id}
                            note={note}
                            content={note.content || ""}
                            mode={editorMode}
                            vimMode={vimMode}
                            active={active}
                        />
                    </div>
                </EditorDropTarget>
            </section>
        </Panel>
    );
}
