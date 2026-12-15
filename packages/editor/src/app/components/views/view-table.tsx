import { createColumns, Table, Tag, type TagProps } from "@g4rcez/components";
import { LinkIcon } from "@phosphor-icons/react/dist/csr/Link";
import { StarIcon } from "@phosphor-icons/react/dist/csr/Star";
import { Fragment } from "react";
import { Link } from "react-router-dom";
import { PropertyInput } from "@/app/elements/property-input";
import { usePropertyTypes } from "@/app/hooks/use-property-types";
import { inferPropertyType } from "@/lib/properties";
import type { Row } from "@/lib/views/engine";
import { columnLabel, getRowValue, propertyKeyOf } from "@/lib/views/row";
import type { ViewColumn } from "@/store/repositories/entities/view";
import { Dates } from "@/lib/dates";

const NOTE_TYPE_THEME: Record<string, TagProps["theme"]> = {
    json: "warn",
    quick: "muted",
    note: "primary",
    freehand: "secondary",
    task: "primary",
    template: "secondary",
    "read-it-later": "info",
};

function formatDate(value: unknown): string {
    if (!value) {return "";}
    const d = value instanceof Date ? value : new Date(value as string);
    if (Number.isNaN(d.getTime())) {return String(value);}
    return Dates.yearMonthDay(d);
}

const isNoteField = (field: string, name: string): boolean => field === name || field === `notes.${name}`;

type OnWrite = (noteId: string, key: string, value: unknown) => void;

const PropertyCell = ({ noteId, name, value, onWrite }: { noteId: string; name: string; value: unknown; onWrite: OnWrite }) => {
    const registry = usePropertyTypes();
    const onChange = (next: unknown) => onWrite(noteId, name, next);
    return (
        <div className="min-w-32">
            <PropertyInput
                commitOnBlur
                name={`${name}`}
                type={inferPropertyType(name, value, registry)}
                value={value}
                options={registry[name]?.options ?? []}
                onChange={onChange}
            />
        </div>
    );
};

const CellValue = ({ row, column, onWrite }: { row: Row; column: ViewColumn; onWrite: OnWrite }) => {
    const value = getRowValue(row, column.field);
    const field = column.field;
    const property = propertyKeyOf(field);
    const id = row["notes.id"] as string | undefined;
    if (property !== null && id) {
        return <PropertyCell noteId={id} name={property} value={value} onWrite={onWrite} />;
    }
    if (isNoteField(field, "title")) {
        const noteId = row["notes.id"] as string | undefined;
        if (noteId) {
            return (
                <Link
                    to={`/note/${noteId}`}
                    className="flex gap-1.5 items-baseline transition-colors duration-300 ease-linear hover:underline text-primary hover:text-primary-hover"
                >
                    <LinkIcon className="min-w-3" size={11} />
                    {String(value ?? "")}
                </Link>
            );
        }
    }
    if (isNoteField(field, "noteType")) {
        const t = String(value ?? "note");
        return (
            <Tag size="small" theme={NOTE_TYPE_THEME[t] ?? "neutral"} className="rounded-xl">
                {t}
            </Tag>
        );
    }
    if (isNoteField(field, "tags")) {
        const tags = Array.isArray(value) ? (value as Array<string>) : [];
        if (tags.length === 0) {return <span className="text-foreground/30">—</span>;}
        return (
            <div className="flex flex-wrap gap-1">
                {tags.map((tag) => (
                    <Tag key={tag} size="tiny" theme="neutral" className="rounded-xl">
                        {tag}
                    </Tag>
                ))}
            </div>
        );
    }
    if (isNoteField(field, "favorite")) {
        return value ? <StarIcon size={14} className="text-warn" weight="fill" /> : null;
    }
    if (isNoteField(field, "createdAt") || isNoteField(field, "updatedAt")) {
        return <span>{formatDate(value)}</span>;
    }
    if (isNoteField(field, "content")) {
        const str = String(value ?? "");
        return <span className="text-foreground text-xs truncate max-w-48 block">{str.slice(0, 80)}</span>;
    }
    if (value == null) {return <span className="text-foreground">—</span>;}
    return <span>{String(value)}</span>;
};

type ViewTableProps = { rows: Array<Row>; columns: Array<ViewColumn>; onWrite: OnWrite };

export function ViewTable({ rows, columns, onWrite }: ViewTableProps) {
    const cols = createColumns((c) => {
        columns.forEach((x) => {
            c.add(x.field as never, columnLabel(x.label), {
                Element: (props) => <CellValue row={props.row as any} column={x} onWrite={onWrite} />,
            });
        });
    });
    if (rows.length === 0) {
        return (
            <div className="flex items-center justify-center py-16 text-foreground/40 text-sm">
                No results match this query.
            </div>
        );
    }
    return (
        <Fragment>
            <Table rows={rows} name="views" useControl={false} cols={cols as Array<any>} />
        </Fragment>
    );
}
