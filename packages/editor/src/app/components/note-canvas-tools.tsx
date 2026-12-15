import { Button, Modal } from "@g4rcez/components";
import type { Excalidraw } from "@excalidraw/excalidraw";
import { type ChangeEvent, type ComponentProps, type DragEvent, type ReactNode, useRef, useState } from "react";
import { exportFile } from "@/lib/export-file";
import { fromJsonCanvas, parseJsonCanvas, toJsonCanvas } from "@/lib/json-canvas";
import { CARD_HEIGHT, CARD_WIDTH, createNoteCard } from "@/lib/note-cards";
import { useGlobalStore } from "@/store/global.store";
import type { Note } from "@/store/note";
import { TREE_NODE_DRAG_TYPE } from "./tree-view/tree-view-utils";
import { NoteLinkPicker, type NoteLinkTarget } from "./freehand-note-links";

type ExcalidrawApi = Parameters<NonNullable<ComponentProps<typeof Excalidraw>["excalidrawAPI"]>>[0];

type Props = {
    api: ExcalidrawApi | null;
    note: Note;
    onAdd: (elements: ReadonlyArray<unknown>) => void;
    children: ReactNode;
};

/** The note cards of a canvas: adding them, and reading and writing JSON Canvas files. */
export function NoteCanvasTools({ api, note, onAdd, children }: Props) {
    const [state] = useGlobalStore((current) => ({ notes: current.notes, directory: current.directory }));
    const [picking, setPicking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const others = state.notes.filter((item) => item.id !== note.id && !item.deletedAt);

    /** A card at a point of the window, or at the middle of the drawing. */
    const addCard = (noteId: string, point?: { x: number; y: number }) => {
        if (!api) {return;}
        const { scrollX, scrollY, zoom, width, height, offsetLeft, offsetTop } = api.getAppState();
        const local = point ? { x: point.x - offsetLeft, y: point.y - offsetTop } : { x: width / 2, y: height / 2 };
        onAdd([
            createNoteCard(noteId, {
                x: local.x / zoom.value - scrollX - CARD_WIDTH / 2,
                y: local.y / zoom.value - scrollY - CARD_HEIGHT / 2,
            }),
        ]);
    };

    const openPicker = () => setPicking(true);
    const closePicker = () => setPicking(false);
    const onChoose = (target: NoteLinkTarget) => {
        addCard(target.id);
        closePicker();
    };

    const onExport = () => {
        if (!api) {return;}
        const canvas = toJsonCanvas(api.getSceneElements(), state.notes, state.directory);
        const blob = new Blob([JSON.stringify(canvas, null, "\t")], { type: "application/json" });
        exportFile(`${note.title}.canvas`, blob).catch((error_: unknown) => {
            setError(error_ instanceof Error ? error_.message : "Could not export the canvas.");
        });
    };

    const chooseFile = () => fileRef.current?.click();
    const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) {return;}
        setError(null);
        try {
            onAdd(fromJsonCanvas(parseJsonCanvas(await file.text()), others));
            api?.scrollToContent(undefined, { fitToContent: true });
        } catch (error_) {
            setError(error_ instanceof Error ? error_.message : "Could not read the canvas.");
        }
    };

    // A file dragged from the workspace tree becomes a card. Excalidraw keeps every other drop.
    const isTreeDrag = (event: DragEvent) => event.dataTransfer.types.includes(TREE_NODE_DRAG_TYPE);
    const onDragOver = (event: DragEvent) => {
        if (!isTreeDrag(event)) {return;}
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
    };
    const onDrop = (event: DragEvent) => {
        if (!isTreeDrag(event)) {return;}
        event.preventDefault();
        event.stopPropagation();
        const path = event.dataTransfer.getData(TREE_NODE_DRAG_TYPE);
        const dropped = others.find((item) => item.filePath === path);
        if (dropped) {addCard(dropped.id, { x: event.clientX, y: event.clientY });}
    };

    return (
        <div className="flex flex-col h-full min-h-0 w-full bg-background">
            <div role="toolbar" aria-label="Canvas" className="flex flex-wrap gap-2 items-center px-3 py-1 border-b border-card-border">
                <Button size="tiny" theme="ghost-muted" onClick={openPicker}>
                    Add note card
                </Button>
                <Button size="tiny" theme="ghost-muted" onClick={chooseFile}>
                    Import .canvas
                </Button>
                <Button size="tiny" theme="ghost-muted" onClick={onExport}>
                    Export .canvas
                </Button>
                <input
                    ref={fileRef}
                    type="file"
                    accept=".canvas,application/json"
                    aria-label="Canvas file"
                    className="hidden"
                    onChange={onFile}
                />
                {error ? (
                    <p role="alert" className="text-xs text-danger">
                        {error}
                    </p>
                ) : null}
            </div>
            <div className="flex-1 min-h-0" onDragOverCapture={onDragOver} onDropCapture={onDrop}>
                {children}
            </div>
            <Modal open={picking} animate={false} onChange={closePicker} title="Add note card" className="max-w-md">
                <NoteLinkPicker notes={others} onChoose={onChoose} />
            </Modal>
        </div>
    );
}
