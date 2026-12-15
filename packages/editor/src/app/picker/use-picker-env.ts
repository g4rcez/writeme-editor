import { useMemo } from "react";
import { useKeyOverrides } from "@/app/keyboard/use-key-settings";
import { useCommandContext } from "@/app/keyboard/use-command-context";
import { useAiChatTabs } from "@/app/hooks/use-ai-chat-tabs";
import { useTemplates } from "@/app/hooks/use-templates";
import { readNoteOpens } from "@/lib/note-opens";
import { isFloatingEditorWindow } from "@/lib/window-mode";
import { getWorkspaceKey, useGlobalStore } from "@/store/global.store";
import { usePickerData } from "./use-picker-data";
import type { PickerEnv, PickerScope, PickerSourceId } from "./types";

/** What the sources read. Opens and the clock are fixed while the picker is open, so the order of a list does not jump. */
export function usePickerEnv(open: boolean, source: PickerSourceId, scope: PickerScope | null, refresh: number): PickerEnv {
    const commandContext = useCommandContext();
    const keyOverrides = useKeyOverrides();
    const { templates } = useTemplates();
    const [state] = useGlobalStore((current) => ({
        notes: current.notes,
        tabs: current.tabs,
        note: current.note,
        directory: current.directory,
        noteGroups: current.noteGroups,
        noteGroupMembers: current.noteGroupMembers,
        terminalSessions: current.terminalSessions,
    }));
    const chats = useAiChatTabs(state.directory, state.tabs);
    const data = usePickerData(open, source, refresh);
    const workspaceKey = getWorkspaceKey(state.directory);
    const opens = useMemo(() => (open ? readNoteOpens(workspaceKey) : {}), [open, workspaceKey]);
    const now = useMemo(() => (open ? Date.now() : 0), [open]);
    const chatTitles = useMemo(() => new Map([...chats].map(([id, chat]) => [id, chat.title ?? ""])), [chats]);

    return useMemo(
        () => ({
            now,
            opens,
            templates,
            chatTitles,
            scope,
            data,
            keyOverrides,
            commandContext,
            notes: state.notes,
            tabs: state.tabs,
            note: state.note,
            directory: state.directory,
            noteGroups: state.noteGroups,
            noteGroupMembers: state.noteGroupMembers,
            floating: isFloatingEditorWindow,
            terminalSessions: state.terminalSessions,
        }),
        [now, opens, templates, chatTitles, scope, data, keyOverrides, commandContext, state],
    );
}
