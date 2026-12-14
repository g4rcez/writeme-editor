import { useMemo } from "react";
import { inferPropertyType, noteProperties, type PropertyType } from "@/lib/properties";
import { useGlobalStore } from "@/store/global.store";
import { usePropertyTypes } from "./use-property-types";

export type PropertyField = { key: string; type: PropertyType };

/** Every property that the loaded notes have, with its type. */
export function usePropertyFields(): Array<PropertyField> {
    const [state] = useGlobalStore((current) => ({ notes: current.notes }));
    const registry = usePropertyTypes();
    return useMemo(() => {
        const fields = new Map<string, PropertyType>();
        for (const note of state.notes) {
            for (const [key, value] of Object.entries(noteProperties(note))) {
                if (!fields.has(key)) {fields.set(key, inferPropertyType(key, value, registry));}
            }
        }
        return Array.from(fields, ([key, type]) => ({ key, type }));
    }, [state.notes, registry]);
}
