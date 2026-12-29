import { CalendarDotsIcon } from "@phosphor-icons/react/dist/csr/CalendarDots";
import { CheckSquareIcon } from "@phosphor-icons/react/dist/csr/CheckSquare";
import { GearIcon } from "@phosphor-icons/react/dist/csr/Gear";
import { HouseIcon } from "@phosphor-icons/react/dist/csr/House";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { NotebookIcon } from "@phosphor-icons/react/dist/csr/Notebook";
import { NotePencilIcon } from "@phosphor-icons/react/dist/csr/NotePencil";
import { SidebarSimpleIcon } from "@phosphor-icons/react/dist/csr/SidebarSimple";
import { SparkleIcon } from "@phosphor-icons/react/dist/csr/Sparkle";
import { SquaresFourIcon } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { StackIcon } from "@phosphor-icons/react/dist/csr/Stack";
import { FileTextIcon } from "@phosphor-icons/react/dist/csr/FileText";
import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import { type FocusEvent, type JSX, type KeyboardEvent, type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ExplorerPane } from "@/app/components/explorer/explorer-pane";
import { findCommand } from "@/app/keyboard/registry";
import { useKeyHint, withKeyHint } from "@/app/keyboard/use-key-hint";
import { useCommandContext } from "@/app/keyboard/use-command-context";
import { openNote } from "@/app/picker/open-note";
import { pickerDispatch } from "@/app/picker/picker-store";
import { FEATURES } from "@/lib/build-features";
import { isElectron } from "@/lib/is-electron";
import { supportsAI } from "@/lib/platform";
import { recentNotes } from "@/lib/recent-notes";
import { workspaceName } from "@/lib/recent-workspaces";
import { globalDispatch, useGlobalStore } from "@/store/global.store";
import { type SidebarSection as SectionName, uiDispatch, useUIStore } from "@/store/ui.store";
import { WritemeMark } from "../writeme-mark";
import { SidebarRow } from "./sidebar-row";
import { SidebarSection } from "./sidebar-section";

const RECENT_NOTES = 5;
const ROW_SELECTOR = "[data-sidebar-row]";
const TREE_ITEM_SELECTOR = '[role="treeitem"]';

type NavItem = {
    id: string;
    label: string;
    hint?: string;
    path: string;
    exact?: boolean;
    icon: ReactNode;
    run: () => void;
};

const isUnder = (pathname: string, item: Pick<NavItem, "path" | "exact">): boolean =>
    item.exact ? pathname === item.path : pathname === item.path || pathname.startsWith(`${item.path}/`);

const visibleRows = (root: HTMLElement): Array<HTMLElement> =>
    Array.from(root.querySelectorAll<HTMLElement>(ROW_SELECTOR)).filter((row) => !row.closest("[hidden]"));

const treeEntry = (root: HTMLElement): HTMLElement | null =>
    root.querySelector<HTMLElement>(`${TREE_ITEM_SELECTOR}[aria-selected="true"]`) ??
    root.querySelector<HTMLElement>(TREE_ITEM_SELECTOR);

/**
 * The left edge, as one column like Linear's: the workspace and its search and new-note buttons on top, the pages, a
 * few folding sections (the other pages, the notes edited last, the files) and the settings at the foot. The rows are
 * one list for the keyboard: Tab enters it once, the arrows walk down through the pages and on into the file tree.
 */
export function AppSidebar(): JSX.Element {
    const { pathname } = useLocation();
    const context = useCommandContext();
    const root = useRef<HTMLDivElement>(null);
    const [state] = useGlobalStore((current) => ({
        notes: current.notes,
        directory: current.directory,
        explorerRoot: current.explorerRoot,
    }));
    const [ui] = useUIStore((current) => ({ sections: current.sidebarSections }));
    const [rowWithFocus, setRowWithFocus] = useState<string | null>(null);
    const hints = {
        home: useKeyHint("nav.home"),
        today: useKeyHint("nav.today"),
        tasks: useKeyHint("nav.tasks"),
        notes: useKeyHint("notes.all"),
        views: useKeyHint("views.open"),
        groups: useKeyHint("groups.manage"),
        settings: useKeyHint("settings.open"),
        sidebar: useKeyHint("view.toggle-explorer"),
        find: useKeyHint("notes.find"),
        newNote: useKeyHint("note.new"),
    };

    const run = useCallback((commandId: string): void => void findCommand(commandId)?.run(context), [context]);
    const showsAi = FEATURES.ai && supportsAI();

    const pages = useMemo<Array<NavItem>>(
        () => [
            { id: "home", label: "Home", hint: hints.home, path: "/", exact: true, icon: <HouseIcon size={16} />, run: () => run("nav.home") },
            { id: "today", label: "Today", hint: hints.today, path: "/today", icon: <CalendarDotsIcon size={16} />, run: () => run("nav.today") },
            { id: "tasks", label: "Open tasks", hint: hints.tasks, path: "/tasks", icon: <CheckSquareIcon size={16} />, run: () => run("nav.tasks") },
            { id: "notes", label: "All notes", hint: hints.notes, path: "/notes", icon: <NotebookIcon size={16} />, run: () => run("notes.all") },
        ],
        [hints.home, hints.today, hints.tasks, hints.notes, run],
    );
    const more = useMemo<Array<NavItem>>(
        () => [
            { id: "views", label: "Views", hint: hints.views, path: "/views", icon: <StackIcon size={16} />, run: () => run("views.open") },
            { id: "groups", label: "Groups", hint: hints.groups, path: "/groups", icon: <SquaresFourIcon size={16} />, run: () => run("groups.manage") },
            ...(showsAi
                ? [{ id: "chat", label: "AI chat", path: "/chat", icon: <SparkleIcon size={16} />, run: () => context.navigate("/chat") }]
                : []),
        ],
        [hints.views, hints.groups, showsAi, run, context],
    );
    const recent = useMemo(() => recentNotes(state.notes, RECENT_NOTES), [state.notes]);

    const currentRow = pages.find((item) => isUnder(pathname, item))?.id ?? "home";
    const tabStopId = rowWithFocus ?? currentRow;
    const workspacePath = state.explorerRoot ?? state.directory;
    const workspaceLabel = workspacePath ? workspaceName(workspacePath) : "Writeme";
    const sidebarLabel = "Hide the sidebar";

    const toggle = (section: SectionName) => () => uiDispatch.toggleSidebarSection(section);
    const openWorkspaces = (): void => pickerDispatch.open("workspaces");
    const openSearch = (): void => pickerDispatch.open("notes");
    const newNote = (): void => globalDispatch.setCreateNoteDialog({ isOpen: true, type: "note" });
    const hide = (): void => uiDispatch.toggleExplorer();

    const trackFocus = (event: FocusEvent<HTMLElement>): void => {
        const id = (event.target as HTMLElement).closest<HTMLElement>(ROW_SELECTOR)?.dataset.sidebarRow;
        if (id) {setRowWithFocus(id);}
    };

    const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>): void => {
        const column = root.current;
        const target = event.target as HTMLElement;
        if (!column || event.altKey || event.ctrlKey || event.metaKey) {return;}
        const rows = visibleRows(column);
        const tree = column.querySelector<HTMLElement>('[role="tree"]');
        const treeShown = tree !== null && !tree.closest("[hidden]");
        const above = treeShown ? rows.filter((row) => Boolean(row.compareDocumentPosition(tree) & Node.DOCUMENT_POSITION_FOLLOWING)) : rows;
        const below = rows.filter((row) => !above.includes(row));
        const item = target.closest<HTMLElement>(TREE_ITEM_SELECTOR);
        if (item && treeShown) {
            // The tree keeps its own arrows. At its first and last file one more arrow leaves it for the rows around it.
            const items = Array.from(tree.querySelectorAll<HTMLElement>(TREE_ITEM_SELECTOR));
            const leave = event.key === "ArrowUp" && item === items[0] ? above.at(-1) : event.key === "ArrowDown" && item === items.at(-1) ? below[0] : undefined;
            if (leave) {
                event.preventDefault();
                event.stopPropagation();
                leave.focus();
            }
            return;
        }
        const row = target.closest<HTMLElement>(ROW_SELECTOR);
        if (!row) {return;}
        const index = rows.indexOf(row);
        const section = row.dataset.sidebarSection as SectionName | undefined;
        const entry = treeShown ? treeEntry(column) : null;
        if (event.key === "ArrowDown") {
            event.preventDefault();
            (entry && row === above.at(-1) ? entry : rows[index + 1])?.focus();
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            (entry && row === below[0] ? entry : rows[index - 1])?.focus();
        } else if (event.key === "Home") {
            event.preventDefault();
            rows[0]?.focus();
        } else if (event.key === "End") {
            event.preventDefault();
            rows.at(-1)?.focus();
        } else if (section && event.key === "ArrowRight" && !ui.sections[section]) {
            event.preventDefault();
            uiDispatch.toggleSidebarSection(section);
        } else if (section && event.key === "ArrowLeft" && ui.sections[section]) {
            event.preventDefault();
            uiDispatch.toggleSidebarSection(section);
        }
    };

    const renderItem = (item: NavItem): JSX.Element => (
        <SidebarRow
            key={item.id}
            id={item.id}
            label={item.label}
            hint={item.hint}
            icon={item.icon}
            active={isUnder(pathname, item)}
            tabStop={tabStopId === item.id}
            onSelect={item.run}
        />
    );

    return (
        <nav ref={root} aria-label="Workspace" className="writeme-sidebar" onFocusCapture={trackFocus} onKeyDownCapture={onKeyDownCapture}>
            <header className="writeme-sidebar-header">
                {isElectron() ? (
                    <button type="button" className="writeme-sidebar-workspace" title="Switch workspace" onClick={openWorkspaces}>
                        <WorkspaceBadge name={workspaceLabel} />
                        <span className="min-w-0 truncate">{workspaceLabel}</span>
                        <CaretDownIcon size={10} weight="bold" aria-hidden="true" className="shrink-0 text-muted-foreground" />
                    </button>
                ) : (
                    <div className="writeme-sidebar-workspace writeme-sidebar-workspace--static">
                        <WritemeMark className="size-4 shrink-0" />
                        <span className="min-w-0 truncate">Writeme</span>
                    </div>
                )}
                <button type="button" className="writeme-sidebar-icon-button" aria-label="Search notes" title={withKeyHint("Search notes", hints.find)} onClick={openSearch}>
                    <MagnifyingGlassIcon size={15} aria-hidden="true" />
                </button>
                <button type="button" className="writeme-sidebar-icon-button writeme-sidebar-icon-button--raised" aria-label="New note" title={withKeyHint("New note", hints.newNote)} onClick={newNote}>
                    <NotePencilIcon size={15} aria-hidden="true" />
                </button>
            </header>
            <div className="writeme-sidebar-body">
                <div className="writeme-sidebar-group">{pages.map(renderItem)}</div>
                <SidebarSection id="workspace" title="Workspace" open={ui.sections.workspace} tabStop={tabStopId === "section-workspace"} onToggle={toggle("workspace")}>
                    {more.map(renderItem)}
                </SidebarSection>
                {recent.length > 0 ? (
                    <SidebarSection id="recent" title="Recent" open={ui.sections.recent} tabStop={tabStopId === "section-recent"} onToggle={toggle("recent")}>
                        {recent.map((note) => (
                            <SidebarRow
                                key={note.id}
                                id={`note-${note.id}`}
                                label={note.title || "Untitled"}
                                icon={<FileTextIcon size={16} />}
                                active={pathname === `/note/${note.id}`}
                                tabStop={tabStopId === `note-${note.id}`}
                                onSelect={() => void openNote(note.id, context.navigate)}
                            />
                        ))}
                    </SidebarSection>
                ) : null}
                <SidebarSection id="files" title="Files" open={ui.sections.files} tabStop={tabStopId === "section-files"} onToggle={toggle("files")}>
                    <ExplorerPane embedded />
                </SidebarSection>
            </div>
            <footer className="writeme-sidebar-footer">
                <SidebarRow
                    id="settings"
                    label="Settings"
                    hint={hints.settings}
                    icon={<GearIcon size={16} />}
                    active={isUnder(pathname, { path: "/settings" })}
                    tabStop={tabStopId === "settings"}
                    onSelect={() => run("settings.open")}
                />
                <button type="button" className="writeme-sidebar-icon-button" aria-label={sidebarLabel} title={withKeyHint(sidebarLabel, hints.sidebar)} onClick={hide}>
                    <SidebarSimpleIcon size={15} aria-hidden="true" />
                </button>
            </footer>
        </nav>
    );
}

/** The first letter of the workspace, in a small tile, where Linear shows the team avatar. */
function WorkspaceBadge({ name }: { name: string }): JSX.Element {
    return (
        <span aria-hidden="true" className="writeme-sidebar-badge">
            {name.trim().charAt(0).toUpperCase() || "W"}
        </span>
    );
}
