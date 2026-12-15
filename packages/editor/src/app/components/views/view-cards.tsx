import type { Row } from "@/lib/views/engine";
import type { ViewColumn } from "@/store/repositories/entities/view";
import { ViewCard } from "./view-card";

export function ViewCards({ rows, columns }: { rows: Array<Row>; columns: Array<ViewColumn> }) {
    if (rows.length === 0) {
        return <p className="py-16 text-sm text-center text-foreground/40">No results match this query.</p>;
    }
    return (
        <ul aria-label="Cards" className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
            {rows.map((row, index) => (
                <li key={(row["notes.id"] as string | undefined) ?? index}>
                    <ViewCard row={row} columns={columns} />
                </li>
            ))}
        </ul>
    );
}
