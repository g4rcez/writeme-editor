import { Link } from "react-router-dom";
import { Dates } from "@/lib/dates";
import { formatPropertyValue } from "@/lib/properties";
import type { Row } from "@/lib/views/engine";
import { columnLabel, getRowValue } from "@/lib/views/row";
import type { ViewColumn } from "@/store/repositories/entities/view";

const isTitle = (field: string): boolean => field === "title" || field === "notes.title";

function display(value: unknown): string {
    if (value instanceof Date) {return Dates.yearMonthDay(value);}
    return formatPropertyValue("text", value);
}

export const ViewCard = ({ row, columns }: { row: Row; columns: Array<ViewColumn> }) => {
    const id = row["notes.id"] as string | undefined;
    const title = String(getRowValue(row, "title") ?? "");
    const fields = columns
        .filter((column) => !isTitle(column.field))
        .map((column) => ({ ...column, value: display(getRowValue(row, column.field)) }))
        .filter((column) => column.value !== "");

    return (
        <article aria-label={title} className="flex flex-col gap-2 p-3 rounded-md border border-card-border bg-card-background">
            {id ? (
                <Link to={`/note/${id}`} draggable={false} className="font-medium text-primary hover:underline">
                    {title}
                </Link>
            ) : (
                <span className="font-medium">{title}</span>
            )}
            {fields.length > 0 ? (
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs">
                    {fields.map((field) => (
                        <div key={field.field} className="contents">
                            <dt className="text-muted-foreground">{columnLabel(field.label)}</dt>
                            <dd className="truncate">{field.value}</dd>
                        </div>
                    ))}
                </dl>
            ) : null}
        </article>
    );
};
