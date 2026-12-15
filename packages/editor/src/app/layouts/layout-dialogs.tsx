import { lazy } from "react";
import { CommandBindings } from "@/app/components/command-bindings";
import { KeyboardClickHints } from "@/app/components/keyboard-click-hints";
import { LazyWhenOpen } from "@/app/components/lazy-when-open";
import { useSequenceStore } from "@/app/keyboard/sequence-store";
import { supportsAI } from "@/lib/platform";
import { useGlobalStore } from "@/store/global.store";
import { useUIStore } from "@/store/ui.store";

// Each of these loads the first time it opens, so none of them costs anything at startup.
const AIDrawer = lazy(() => import("@/app/ai/ai-drawer").then((m) => ({ default: m.AIDrawer })));
const Commander = lazy(() => import("@/app/commander").then((m) => ({ default: m.Commander })));
const AddToGroupDialog = lazy(() =>
    import("@/app/components/add-to-group-dialog").then((m) => ({ default: m.AddToGroupDialog })),
);
const CreateNoteDialog = lazy(() =>
    import("@/app/components/create-note-dialog").then((m) => ({ default: m.CreateNoteDialog })),
);
const CreateTemplateDialog = lazy(() =>
    import("@/app/components/create-template-dialog").then((m) => ({ default: m.CreateTemplateDialog })),
);
const CreateVariableDialog = lazy(() =>
    import("@/app/components/create-variable-dialog").then((m) => ({ default: m.CreateVariableDialog })),
);
const DirectoryBrowserDialog = lazy(() =>
    import("@/app/components/directory-browser-dialog").then((m) => ({ default: m.DirectoryBrowserDialog })),
);
const FindReplaceBar = lazy(() =>
    import("@/app/components/find-replace-bar").then((m) => ({ default: m.FindReplaceBar })),
);
const GitSyncDialog = lazy(() => import("@/app/components/git-sync-dialog").then((m) => ({ default: m.GitSyncDialog })));
const InspectJsonDialog = lazy(() =>
    import("@/app/components/inspect-json-dialog").then((m) => ({ default: m.InspectJsonDialog })),
);
const MediaPreview = lazy(() => import("@/app/components/media-preview").then((m) => ({ default: m.MediaPreview })));
const ReadItLaterDialog = lazy(() =>
    import("@/app/components/read-it-later-dialog").then((m) => ({ default: m.ReadItLaterDialog })),
);
const RecentNotesDialog = lazy(() =>
    import("@/app/components/recent-notes-dialog").then((m) => ({ default: m.RecentNotesDialog })),
);
const TasksDialog = lazy(() => import("@/app/components/tasks-dialog").then((m) => ({ default: m.TasksDialog })));
const KeyHints = lazy(() => import("@/app/keyboard/key-hints").then((m) => ({ default: m.KeyHints })));
const ShortcutsCommands = lazy(() =>
    import("@/app/tutorial/shortcuts-commands").then((m) => ({ default: m.ShortcutsCommands })),
);

export function LayoutDialogs() {
    const [state, dispatch] = useGlobalStore((state) => ({
        addToGroupDialog: state.addToGroupDialog,
        aiDrawerOpen: state.aiDrawer.isOpen,
        commander: state.commander,
        createNoteOpen: state.createNoteDialog.isOpen,
        createTemplateOpen: state.createTemplateDialog.isOpen,
        createVariableOpen: state.createVariableDialog.isOpen,
        directoryBrowserDialog: state.directoryBrowserDialog,
        help: state.help,
        inspectJsonDialog: state.inspectJsonDialog,
        note: state.note,
        noteGroups: state.noteGroups,
        notes: state.notes,
        readItLaterDialog: state.readItLaterDialog,
        recentNotesDialog: state.recentNotesDialog,
        tabs: state.tabs,
        terminalSessions: state.terminalSessions,
    }));
    const [sequence] = useSequenceStore((state) => ({ active: state.active }));
    const [ui] = useUIStore((state) => ({
        findReplaceOpen: state.findReplace.isOpen,
        gitOpen: state.gitDialog.open,
        mediaPreviewOpen: state.mediaPreview.open,
        tasksOpen: state.tasksDialog.isOpen,
    }));

    return (
        <>
            <CommandBindings />
            <LazyWhenOpen open={state.commander.enabled}>
                <Commander
                    note={state.note}
                    tabs={state.tabs}
                    dispatch={dispatch}
                    notes={state.notes}
                    commander={state.commander}
                    noteGroups={state.noteGroups}
                    terminalSessions={state.terminalSessions}
                />
            </LazyWhenOpen>
            <LazyWhenOpen open={state.help}>
                <ShortcutsCommands />
            </LazyWhenOpen>
            <LazyWhenOpen open={ui.findReplaceOpen}>
                <FindReplaceBar />
            </LazyWhenOpen>
            <LazyWhenOpen open={state.createNoteOpen}>
                <CreateNoteDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={state.createTemplateOpen}>
                <CreateTemplateDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={state.createVariableOpen}>
                <CreateVariableDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={state.recentNotesDialog}>
                <RecentNotesDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={state.readItLaterDialog}>
                <ReadItLaterDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={state.addToGroupDialog}>
                <AddToGroupDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={state.directoryBrowserDialog}>
                <DirectoryBrowserDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={state.inspectJsonDialog}>
                <InspectJsonDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={ui.tasksOpen}>
                <TasksDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={ui.gitOpen}>
                <GitSyncDialog />
            </LazyWhenOpen>
            <LazyWhenOpen open={ui.mediaPreviewOpen}>
                <MediaPreview />
            </LazyWhenOpen>
            {supportsAI() && (
                <LazyWhenOpen open={state.aiDrawerOpen}>
                    <AIDrawer />
                </LazyWhenOpen>
            )}
            <LazyWhenOpen open={sequence.active}>
                <KeyHints />
            </LazyWhenOpen>
            <KeyboardClickHints />
        </>
    );
}
