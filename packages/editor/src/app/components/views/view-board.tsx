import { Select } from "@g4rcez/components";
import {
    DndContext,
    type DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import type { ChangeEvent, ReactNode } from "react";
import type { PropertyField } from "@/app/hooks/use-property-fields";
import { usePropertyTypes } from "@/app/hooks/use-property-types";
import { formatPropertyValue, toPropertyValue } from "@/lib/properties";
import type { Row } from "@/lib/views/engine";
import type { ViewColumn } from "@/store/repositories/entities/view";
import { ViewCard } from "./view-card";

const UNGROUPABLE = ["list", "object", "multiline"];
const NO_VALUE = "No value";

const BoardColumn = ({ value, label, count, children }: { value: string; label: string; count: number; children: ReactNode }) => {
    const { setNodeRef, isOver } = useDroppable({ id: value });
    return (
        <section
            ref={setNodeRef}
            aria-label={label}
            className={`flex flex-col gap-2 p-2 w-64 rounded-md border shrink-0 ${isOver ? "border-primary" : "border-card-border"}`}
        >
            <h3 className="flex justify-between text-sm font-semibold">
                <span>{label}</span>
                <span className="text-muted-foreground">{count}</span>
            </h3>
            {children}
        </section>
    );
};

const BoardCard = ({ id, row, columns }: { id: string; row: Row; columns: Array<ViewColumn> }) => {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id });
    return (
        <div
            ref={setNodeRef}
            {...attributes}
            {...listeners}
            style={{ transform: CSS.Translate.toString(transform) }}
            className={`touch-none cursor-grab ${isDragging ? "relative z-10 opacity-80" : ""}`}
        >
            <ViewCard row={row} columns={columns} />
        </div>
    );
};

type Props = {
    rows: Array<Row>;
    columns: Array<ViewColumn>;
    fields: Array<PropertyField>;
    groupBy: string | undefined;
    onGroupBy: (key: string) => void;
    onMove: (noteId: string, key: string, value: unknown) => void;
};

export function ViewBoard({ rows, columns, fields, groupBy, onGroupBy, onMove }: Props) {
    const registry = usePropertyTypes();
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor),
    );
    const groupable = fields.filter((field) => !UNGROUPABLE.includes(field.type));
    const group =
        groupable.find((field) => field.key === groupBy) ??
        groupable.find((field) => field.type === "select" || field.type === "checkbox");

    const onSelect = (event: ChangeEvent<HTMLSelectElement>) => onGroupBy(event.target.value);
    const picker = (
        <Select
            title="Group by"
            container="w-60"
            value={group?.key ?? ""}
            options={[{ value: "", label: "Choose a property" }, ...groupable.map((f) => ({ value: f.key, label: f.key }))]}
            onChange={onSelect}
        />
    );
    if (!group) {
        return (
            <div className="flex flex-col gap-3">
                {picker}
                <p className="text-sm text-muted-foreground">A board groups notes by one of their properties.</p>
            </div>
        );
    }

    const cards = rows.flatMap((row) => {
        const id = row["notes.id"] as string | undefined;
        if (!id) {return [];}
        const raw = (row["notes.properties"] as Record<string, unknown> | undefined)?.[group.key];
        const value = formatPropertyValue(group.type, raw);
        return [{ id, row, value: group.type === "checkbox" ? String(raw === true) : value }];
    });
    const choices = group.type === "checkbox" ? ["false", "true"] : (registry[group.key]?.options ?? []);
    const values = [...new Set(["", ...choices, ...cards.map((card) => card.value)])].filter(
        (value) => group.type !== "checkbox" || value !== "",
    );
    const label = (value: string): string => {
        if (group.type === "checkbox") {return value === "true" ? "Checked" : "Unchecked";}
        return value || NO_VALUE;
    };
    // Droppable ids cannot be empty, so the column of notes without a value has its own.
    const columnId = (value: string): string => `column:${value}`;

    const onDragEnd = ({ active, over }: DragEndEvent) => {
        const card = cards.find((item) => item.id === active.id);
        if (!card || !over) {return;}
        const value = String(over.id).slice("column:".length);
        if (value === card.value) {return;}
        onMove(card.id, group.key, value === "" ? undefined : toPropertyValue(group.type, value));
    };

    return (
        <div className="flex flex-col gap-3">
            {picker}
            <DndContext sensors={sensors} onDragEnd={onDragEnd}>
                <div className="flex gap-3 overflow-x-auto pb-2 items-start">
                    {values.map((value) => {
                        const inColumn = cards.filter((card) => card.value === value);
                        return (
                            <BoardColumn key={value} value={columnId(value)} label={label(value)} count={inColumn.length}>
                                {inColumn.map((card) => (
                                    <BoardCard key={card.id} id={card.id} row={card.row} columns={columns} />
                                ))}
                            </BoardColumn>
                        );
                    })}
                </div>
            </DndContext>
        </div>
    );
}
