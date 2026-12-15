import { type CommandItemTypes, CommandPalette } from "@g4rcez/components";
import { ChatCircleDotsIcon, NoteIcon, TerminalIcon } from "@phosphor-icons/react";
import { GithubLogoIcon } from "@phosphor-icons/react/dist/csr/GithubLogo";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import type { NoteGroup } from "@/store/repositories/entities/note-group";
import type { Tab } from "@/store/repositories/entities/tab";
import type { TerminalSession } from "@/store/repositories/entities/terminal-session";
import { version } from "@/../../../package.json";
import { useLayoutStore } from "@/app/contexts/layout-context";
import { useTemplates } from "@/app/hooks/use-templates";
import { getExistingDailyQuickNote } from "@/lib/daily-quick-note";
import { availableCommands } from "@/lib/mobile-commands";
import { getRouteForTab, isAiChatTab, isTerminalTab } from "@/lib/tab-target";
import { isFloatingEditorWindow } from "@/lib/window-mode";
import { CommanderType, globalState, type CommanderState, type GlobalDispatchers } from "@/store/global.store";
import { isNoteStub } from "@/store/note";
import { repositories } from "@/store/repositories";
import { uiDispatch } from "@/store/ui.store";
import type { Note } from "@/store/note";
import type { AppCommand, CommandGroup } from "./keyboard/command-types";
import { effectiveShortcuts } from "./keyboard/key-bindings";
import { commandTitle, findCommand, paletteCommands } from "./keyboard/registry";
import { useCommandContext } from "./keyboard/use-command-context";
import { useKeyOverrides } from "./keyboard/use-key-settings";
import { mapShortcutOS } from "./elements/shortcut-items";
import { useAiChatTabs } from "./hooks/use-ai-chat-tabs";
import { useNoteTabs } from "./hooks/use-note-tabs";

const GithubProjectLink = () => (
    <a
        target="_blank"
        rel="noopener noreferrer"
        className="link flex items-center gap-1"
        href="https://github.com/g4rcez/writeme-editor"
    >
        <GithubLogoIcon />
        writeme
    </a>
);

type Props = {
    note: Note | null;
    tabs: Array<Tab>;
    notes: Array<Note>;
    noteGroups: Array<NoteGroup>;
    terminalSessions: Array<TerminalSession>;
    commander: CommanderState;
    dispatch: GlobalDispatchers;
};

export const Commander = (props: Props) => {
    const dispatch = props.dispatch;
    const [, layoutDispatch] = useLayoutStore();
    const { templates } = useTemplates();
    const navigate = useNavigate();
    const commandContext = useCommandContext();
    const keyOverrides = useKeyOverrides();

    const openNoteVersion = useRef(0);
    useEffect(() => () => { openNoteVersion.current += 1; }, []);
    const openNote = useCallback(
        async (noteId: string): Promise<void> => {
            const version = ++openNoteVersion.current;
            if (!isFloatingEditorWindow) {
                navigate(`/note/${noteId}`);
                return;
            }
            const state = globalState();
            const listed = state.note?.id === noteId ? state.note : state.notes.find((note) => note.id === noteId);
            const cached = isNoteStub(listed) ? undefined : listed;
            try {
                const loaded = cached ?? await repositories.notes.getOne(noteId);
                const current = globalState();
                if (version !== openNoteVersion.current || current.directory !== state.directory) {return;}
                const found = current.note?.id === noteId ? current.note : current.notes.find((note) => note.id === noteId);
                const note = found && !isNoteStub(found) ? found : loaded;
                if (!note || note.deletedAt) {
                    uiDispatch.setError("This note is no longer available.");
                    return;
                }
                dispatch.syncNoteFromRepository(note);
                dispatch.setNote(note);
                navigate("/floating-editor");
            } catch {
                if (version === openNoteVersion.current && globalState().directory === state.directory) {
                    uiDispatch.setError("Could not open this note. Try again.");
                }
            }
        },
        [dispatch, navigate],
    );

    const notesSig = useMemo(() => props.notes.map((n: Note) => `${n.id}:${n.title}`).join("|"), [props.notes]);

    const noteGroup = useMemo(
        (): Array<CommandItemTypes> => [
            {
                type: "shortcut",
                title: "Open today's note",
                action: async (args) => {
                    args.setOpen(false);
                    try {
                        const existing = await getExistingDailyQuickNote(new Date());
                        if (existing) {
                            await openNote(existing.id);
                        } else {
                            dispatch.setCreateNoteDialog({ isOpen: true, type: "quick" });
                        }
                    } catch (error) {
                        uiDispatch.setError(error instanceof Error ? error.message : "Failed to open today's note.");
                    }
                },
            },
            ...(!isFloatingEditorWindow
                ? [
                      {
                          type: "shortcut" as const,
                          title: "Search note content",
                          action: (args: { setOpen: (value: boolean) => void }) => {
                              args.setOpen(false);
                              layoutDispatch.setActivity("search");
                              uiDispatch.setSidebarOpen(true);
                          },
                      },
                  ]
                : []),
            ...globalState().notes.map(({ id, title }: Note): CommandItemTypes => ({
                Icon: (
                    <span className="flex items-center gap-1 text-xs text-primary">
                        <NoteIcon />
                        Note
                    </span>
                ),
                type: "shortcut",
                title,
                action: (args) => {
                    args.setOpen(false);
                    void openNote(id);
                },
            })),
        ],
        [notesSig, openNote, layoutDispatch, dispatch],
    );

    const notesById = useNoteTabs(props.notes);
    const chatsById = useAiChatTabs(globalState().directory, props.tabs);
    const terminalSessionsById = useMemo(
        () => new Map(props.terminalSessions.map((session) => [session.id, session])),
        [props.terminalSessions],
    );

    const openedTabsGroup = useMemo(
        (): Array<CommandItemTypes> =>
            [...props.tabs]
                .sort((a, b) => a.order - b.order)
                .map((tab): CommandItemTypes => {
                    const isChatTab = isAiChatTab(tab);
                    const isTerminal = isTerminalTab(tab);
                    const note = isChatTab || isTerminal ? undefined : notesById.get(tab.noteId);
                    const chat = isChatTab ? chatsById.get(tab.noteId) : undefined;
                    const terminalSession = isTerminal ? terminalSessionsById.get(tab.noteId) : undefined;
                    let title = note?.title || "Untitled";
                    let typeLabel = "Tab";
                    let Icon: CommandItemTypes["Icon"];

                    if (isTerminal) {
                        title = terminalSession?.title?.trim() || "Terminal";
                        typeLabel = "Terminal";
                        Icon = (
                            <span className="flex items-center gap-1 text-xs text-primary">
                                <TerminalIcon />
                                Terminal
                            </span>
                        );
                    } else if (isChatTab) {
                        title = chat?.title?.trim() || "AI Chat";
                        typeLabel = "Chat";
                        Icon = (
                            <span className="flex items-center gap-1 text-xs text-primary">
                                <ChatCircleDotsIcon />
                                Chat
                            </span>
                        );
                    }

                    return {
                        Icon,
                        type: "shortcut",
                        title: `${typeLabel}: ${title}`,
                        action: async (args) => {
                            args.setOpen(false);
                            if (isTerminal || isChatTab) {openNoteVersion.current += 1;}
                            if (isTerminal) {
                                await dispatch.addTerminalTab(tab.noteId);
                            } else if (isChatTab) {
                                await dispatch.addAiChatTab(tab.noteId);
                            } else {
                                await openNote(tab.noteId);
                                return;
                            }
                            navigate(getRouteForTab(tab));
                        },
                    };
                }),
        [props.tabs, notesById, chatsById, terminalSessionsById, dispatch, navigate, openNote],
    );

    const toItem = (command: AppCommand): CommandItemTypes => {
        const shortcut = effectiveShortcuts(command, keyOverrides)[0] ?? command.displayShortcut;
        return {
            type: "shortcut",
            title: commandTitle(command),
            shortcut: shortcut ? mapShortcutOS(shortcut) : undefined,
            action: (args) => {
                args.setOpen(false);
                if (command.afterPaletteCloses) {
                    setTimeout(() => void command.run(commandContext), 50);
                    return;
                }
                void command.run(commandContext);
            },
        };
    };
    const itemsOf = (group: CommandGroup): Array<CommandItemTypes> =>
        paletteCommands(group, commandContext).map(toItem);
    const runCommandItem = (id: string): CommandItemTypes | null => {
        const command = findCommand(id);
        return command ? toItem(command) : null;
    };

    const options = useMemo(() => {
        if (props.commander.type === CommanderType.Notes) {
            return noteGroup;
        }

        if (props.commander.type === CommanderType.OpenTabs) {
            return openedTabsGroup;
        }

        const manageTemplates = runCommandItem("templates.manage");
        const group = (title: string, items: Array<CommandItemTypes>): Array<CommandItemTypes> =>
            items.length > 0 ? [{ title, type: "group", items }] : [];

        const templateItem = group("Templates", [
            ...(manageTemplates ? [{ ...manageTemplates, title: "Manage templates" }] : []),
            ...templates.map((t): CommandItemTypes => ({
                title: `Template: ${t.title}`,
                type: "shortcut",
                action: (args) => {
                    args.setOpen(false);
                    setTimeout(() => {
                        dispatch.setCreateNoteDialog({
                            isOpen: true,
                            type: "note",
                            templateId: t.id,
                        });
                    }, 50);
                },
            })),
        ]);

        const noteGroupsItem = group("Note Groups", [
            ...itemsOf("Note Groups"),
            ...props.noteGroups.map((g): CommandItemTypes => ({
                title: `Group: ${g.title}`,
                type: "shortcut",
                action: (args) => {
                    args.setOpen(false);
                    navigate(`/groups/${g.id}`);
                },
            })),
        ]);

        return availableCommands([
            ...group("Notes", [...itemsOf("Notes"), ...noteGroup]),
            ...templateItem,
            ...noteGroupsItem,
            ...group("Git", itemsOf("Git")),
            ...group("Installers", itemsOf("Installers")),
            ...group("Actions", itemsOf("Actions")),
            ...group("Navigate", itemsOf("Navigate")),
            ...group("About", itemsOf("About")),
        ]);
    }, [
        props.commander,
        props.noteGroups,
        props.note,
        props.notes,
        props.tabs,
        noteGroup,
        openedTabsGroup,
        dispatch,
        navigate,
        commandContext,
        keyOverrides,
        templates,
    ]);

    return (
        <CommandPalette
            commands={options}
            open={props.commander.enabled}
            onChangeVisibility={dispatch.commander}
            footer={
                <div className="flex min-w-full items-center justify-between text-sm text-disabled">
                    Version: {version}
                    <GithubProjectLink />
                </div>
            }
        />
    );
};
