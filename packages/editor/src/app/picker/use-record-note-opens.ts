import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { recordNoteOpen } from "@/lib/note-opens";
import { getWorkspaceKey, useGlobalStore } from "@/store/global.store";

const NOTE_ROUTE = /^\/(?:note|quicknote)\/([^/]+)/u;

/** Counts a note as opened each time its page shows, so the picker can put the notes you use first. */
export function useRecordNoteOpens(): void {
    const { pathname } = useLocation();
    const [{ directory }] = useGlobalStore((state) => ({ directory: state.directory }));

    useEffect(() => {
        const id = NOTE_ROUTE.exec(pathname)?.[1];
        if (id) {recordNoteOpen(getWorkspaceKey(directory), decodeURIComponent(id));}
    }, [pathname, directory]);
}
