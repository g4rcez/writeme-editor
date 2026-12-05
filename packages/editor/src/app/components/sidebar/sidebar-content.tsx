import { lazy, Suspense } from "react";
import { useLayoutStore } from "@/app/contexts/layout-context";
import { supportsAI } from "@/lib/platform";
import { NoteListSidebar } from "../note-list/note-list-sidebar";
import { ExplorerPane } from "./explorer-pane";

// The explorer is the pane that shows first. The others load when their activity is selected.
const ChatSidebarContent = lazy(() => import("./chat-sidebar-content").then((m) => ({ default: m.ChatSidebarContent })));
const GroupsPane = lazy(() => import("./groups-pane").then((m) => ({ default: m.GroupsPane })));
const QuickSettingsPane = lazy(() => import("./quick-settings-pane").then((m) => ({ default: m.QuickSettingsPane })));
const SearchPane = lazy(() => import("./search-pane").then((m) => ({ default: m.SearchPane })));
const TagsPane = lazy(() => import("./tags-pane").then((m) => ({ default: m.TagsPane })));
const TemplatesPane = lazy(() => import("./templates-pane").then((m) => ({ default: m.TemplatesPane })));
const TrashPane = lazy(() => import("./trash-pane").then((m) => ({ default: m.TrashPane })));

const ActivityPane = () => {
    const [state] = useLayoutStore();
    switch (state.activeActivity) {
        case "explorer":
            return <ExplorerPane />;
        case "search":
            return <SearchPane />;
        case "favorites":
        case "read-it-later":
            return <NoteListSidebar />;
        case "tags":
            if (state.activeView.type === "tag") {
                return <NoteListSidebar />;
            }
            return <TagsPane />;
        case "templates":
            return <TemplatesPane />;
        case "groups":
            return <GroupsPane />;
        case "trash":
            return <TrashPane />;
        case "settings":
            return <QuickSettingsPane />;
        case "ai":
            return supportsAI() ? <ChatSidebarContent /> : <ExplorerPane />;
        default:
            return <ExplorerPane />;
    }
};

export const SidebarContent = () => (
    <Suspense fallback={null}>
        <ActivityPane />
    </Suspense>
);
