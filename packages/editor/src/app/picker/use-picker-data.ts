import { useEffect, useState } from "react";
import { getWorkspaceChatScope } from "@/app/ai/workspace-context";
import { extractWorkspaceFileReferences } from "@/lib/note-links";
import { useNoteContents } from "@/lib/note-contents";
import { groupTags } from "@/lib/note-tags";
import { supportsAI } from "@/lib/platform";
import { loadWorkspaceFileStatuses } from "@/lib/workspace-file-status";
import { useGlobalStore } from "@/store/global.store";
import { repositories } from "@/store/repositories";
import { EMPTY_PICKER_DATA, type PickerData, type PickerSourceId } from "./types";

type Loaded = { key: string; data: Partial<PickerData> };

/**
 * Loads what the open list needs and the global store does not hold: tags, the Trash, Views, chats, the state of the
 * files that the note refers to, and the text of the listed notes for links. Nothing loads for lists that need nothing.
 * A failure leaves the list empty, as it must not stop the picker.
 */
export function usePickerData(open: boolean, source: PickerSourceId, refresh: number): PickerData {
    const [state] = useGlobalStore((current) => ({
        note: current.note,
        notes: current.notes,
        directory: current.directory,
    }));
    const contentsReady = useNoteContents(open && source === "links" ? "all" : false);
    const [loaded, setLoaded] = useState<Loaded>({ key: "", data: {} });
    const references = open && source === "links" && state.note ? extractWorkspaceFileReferences(state.note.content) : [];
    const referencedPaths = JSON.stringify([...new Set(references.map((reference) => reference.path))]);
    const key = `${open}:${source}:${refresh}:${state.directory ?? ""}:${source === "links" ? referencedPaths : ""}`;

    useEffect(() => {
        if (!open) {return;}
        let current = true;
        const show = (data: Partial<PickerData>): void => {
            if (current) {setLoaded({ key, data });}
        };
        const load = async (): Promise<Partial<PickerData>> => {
            switch (source) {
                case "tags":
                    return { tags: groupTags(await repositories.hashtags.getAll(), state.notes) };
                case "trash":
                    return { trashed: await repositories.notes.getTrashed() };
                case "views":
                    return { views: await repositories.views.getAll() };
                case "chats":
                    return supportsAI() ? { chats: await repositories.ai.getChats(getWorkspaceChatScope(state.directory)) } : {};
                case "links":
                    return { fileStatuses: await loadWorkspaceFileStatuses(state.directory, JSON.parse(referencedPaths) as Array<string>) };
                default:
                    return {};
            }
        };
        load()
            .then(show)
            .catch((error: unknown) => {
                console.error(`Could not load the ${source} list:`, error);
                show({});
            });
        return () => {
            current = false;
        };
    }, [key]);

    const ready = loaded.key === key;
    return { ...EMPTY_PICKER_DATA, ...(ready ? loaded.data : {}), contentsReady, loaded: ready };
}
