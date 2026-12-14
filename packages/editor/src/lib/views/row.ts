import type { Row } from "./engine";

/** The property name of a `properties.x` or `notes.properties.x` column. */
export function propertyKeyOf(field: string): string | null {
    return /^(?:notes\.)?properties\.(.+)$/u.exec(field)?.[1] ?? null;
}

export function getRowValue(row: Row, field: string): unknown {
    if (field in row) {return row[field];}
    const key = propertyKeyOf(field);
    if (key !== null) {return (row["notes.properties"] as Record<string, unknown> | undefined)?.[key];}
    for (const name of Object.keys(row)) {
        if (name.endsWith(`.${field}`)) {return row[name];}
    }
    return undefined;
}

export const columnLabel = (label: string): string => propertyKeyOf(label) ?? label;
