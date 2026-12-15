import { useSyncExternalStore } from "react";
import type { PropertyDefinition, PropertyRegistry } from "@/lib/properties";
import { SettingsService } from "@/store/settings";

const subscribe = (listener: () => void) => {
    window.addEventListener("writeme-settings-changed", listener);
    return () => window.removeEventListener("writeme-settings-changed", listener);
};

const readRegistry = (): PropertyRegistry => SettingsService.load().propertyTypes;

export function usePropertyTypes(): PropertyRegistry {
    return useSyncExternalStore(subscribe, readRegistry);
}

export function savePropertyType(key: string, definition: PropertyDefinition): void {
    SettingsService.save({ propertyTypes: { ...readRegistry(), [key]: definition } }).catch((error: unknown) => {
        console.error("Failed to save the property type:", error);
    });
}
