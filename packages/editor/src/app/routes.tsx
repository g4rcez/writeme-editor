import { lazy, type ReactElement } from "react";
import { createHashRouter, createBrowserRouter, Navigate } from "react-router-dom";
import { BUILD, FEATURES } from "../lib/build-features";
import { isElectron } from "../lib/is-electron";
import { isMobile } from "../lib/platform";
import { RouteErrorBoundary } from "./components/route-error-boundary";
import { usePhoneShell } from "./hooks/use-is-compact";

const WorkspaceAgendaPage = lazy(() => import("./pages/workspace-agenda.page"));
const DashboardPage = lazy(() => import("./pages/dashboard.page"));
const NotePage = lazy(() => import("./pages/note.page"));
const QuicknotePage = lazy(() => import("./pages/quicknote.page"));
const FloatingEditorPage = lazy(() => import("./pages/floating-editor.page"));
const MathnotePage = lazy(() => import("./pages/mathnote.page"));
const AboutPage = lazy(() => import("./pages/about.page"));
const ExamplesPage = lazy(() => import("./pages/examples.page"));
const MathExamplePage = lazy(() => import("./pages/examples/math.page"));
const UuidExamplePage = lazy(() => import("./pages/examples/uuid.page"));
const EvalExamplePage = lazy(() => import("./pages/examples/eval.page"));
const ExprExamplePage = lazy(() => import("./pages/examples/expr.page"));
const MoneyExamplePage = lazy(() => import("./pages/examples/money.page"));
const TableExamplePage = lazy(() => import("./pages/examples/table.page"));
const CopyExamplePage = lazy(() => import("./pages/examples/copy.page"));
const CodeRunExamplePage = lazy(() => import("./pages/examples/code-run.page"));
const TagsPage = lazy(() => import("./pages/tags.page"));
const TagPage = lazy(() => import("./pages/tag.page"));
const NotesListPage = lazy(() => import("./pages/notes-list.page"));
const SharePage = lazy(() => import("./pages/share.page"));
const ReadItLaterPage = lazy(() => import("./pages/read-it-later.page"));
const SettingsLayout = lazy(() => import("./pages/settings/settings-layout"));
const SettingsQuickPage = lazy(() => import("./pages/settings/settings-quick.page"));
const SettingsAppearancePage = lazy(() => import("./pages/settings/settings-appearance.page"));
const SettingsEditorPage = lazy(() => import("./pages/settings/settings-editor.page"));
const SettingsVimPage = lazy(() => import("./pages/settings/settings-vim.page"));
const SettingsShortcutsPage = lazy(() => import("./pages/settings/settings-shortcuts.page"));
const SettingsTrashPage = lazy(() => import("./pages/settings/settings-trash.page"));
const SettingsAIPage = lazy(() => import("./pages/settings/settings-ai.page"));
const SettingsBackupPage = lazy(() => import("./pages/settings/settings-backup.page"));
const SettingsWorkspacePage = lazy(() => import("./pages/settings/settings-workspace.page"));
const SettingsTemplatesPage = lazy(() => import("./pages/settings/settings-templates.page"));
const SettingsVariablesPage = lazy(() => import("./pages/settings/settings-variables.page"));
const SettingsMigrationPage = lazy(() => import("./pages/settings/settings-migration.page"));
const SettingsNotFoundPage = lazy(() => import("./pages/settings/settings-not-found.page"));
const TemplatePage = lazy(() => import("./pages/template.page"));
const MigratePage = lazy(() => import("./pages/migrate.page"));
const GroupsListPage = lazy(() => import("./pages/groups-list.page"));
const GroupDetailPage = lazy(() => import("./pages/group-detail.page"));
const CalendarPage = lazy(() => import("./pages/calendar.page"));
const ViewsListPage = lazy(() => import("./pages/views-list.page"));
const ViewDetailPage = lazy(() => import("./pages/view-detail.page"));
const ChatPage = lazy(() => import("./pages/chat.page"));
const TerminalPage = lazy(() => import("./pages/terminal.page"));
const OAuthCallbackPage = lazy(() => import("./pages/oauth-callback.page"));
const FolderWorkspacePage = lazy(() => import("./pages/folder-workspace.page"));
const GistImportPage = lazy(() => import("./pages/gist-import.page"));
const SettingsPlatformGate = lazy(() =>
    import("./pages/settings/settings-platform-gate").then((module) => ({
        default: module.SettingsPlatformGate,
    })),
);

/** Phones land on the note list; every other layout keeps the dashboard as home. */
const HomeRoute = () => (usePhoneShell() ? <Navigate to="/notes" replace /> : <DashboardPage />);

const createRouter = isElectron() || isMobile() || BUILD.os !== "web" ? createHashRouter : createBrowserRouter;

/** Every window has the same routes. What differs is the layout around them. */
export const createAppRouter = (layout: ReactElement) => createRouter([
    {
        path: "/",
        element: layout,
        errorElement: <RouteErrorBoundary />,
        children: [
            {
                index: true,
                element: <HomeRoute />,
            },
            {
                path: "note/:noteId",
                element: <NotePage />,
            },
            {
                path: "share",
                element: <SharePage />,
            },
            {
                path: "gist",
                element: <GistImportPage />,
            },
            {
                path: "gist/:owner/:gistId",
                element: <GistImportPage />,
            },
            {
                path: "today",
                element: <WorkspaceAgendaPage />,
            },
            {
                path: "tasks",
                element: <WorkspaceAgendaPage />,
            },
            {
                path: "notes",
                element: <NotesListPage />,
            },
            {
                path: "read-it-later",
                element: <ReadItLaterPage />,
            },
            {
                path: "quicknote",
                element: <QuicknotePage />,
            },
            {
                path: "mathnote",
                element: <MathnotePage />,
            },
            {
                path: "floating-editor",
                element: <FloatingEditorPage />,
            },
            {
                path: "quicknote/:noteId",
                element: <NotePage />,
            },
            {
                path: "about",
                element: <AboutPage />,
            },
            {
                path: "tags",
                element: <TagsPage />,
            },
            {
                path: "tags/:id",
                element: <TagPage />,
            },
            {
                path: "settings",
                element: <SettingsLayout />,
                children: [
                    {
                        index: true,
                        element: <Navigate to="quick" replace />,
                    },
                    {
                        path: "quick",
                        element: <SettingsQuickPage />,
                    },
                    {
                        path: "appearance",
                        element: <SettingsAppearancePage />,
                    },
                    {
                        path: "editor",
                        element: <SettingsEditorPage />,
                    },
                    {
                        path: "vim",
                        element: <SettingsVimPage />,
                    },
                    {
                        path: "shortcuts",
                        element: (
                            <SettingsPlatformGate sectionId="shortcuts">
                                <SettingsShortcutsPage />
                            </SettingsPlatformGate>
                        ),
                    },
                    {
                        path: "trash",
                        element: (
                            <SettingsPlatformGate sectionId="trash">
                                <SettingsTrashPage />
                            </SettingsPlatformGate>
                        ),
                    },
                    {
                        path: "ai",
                        element: (
                            <SettingsPlatformGate sectionId="ai">
                                <SettingsAIPage />
                            </SettingsPlatformGate>
                        ),
                    },
                    {
                        path: "backup",
                        element: (
                            <SettingsPlatformGate sectionId="backup">
                                <SettingsBackupPage />
                            </SettingsPlatformGate>
                        ),
                    },
                    {
                        path: "workspace",
                        element: (
                            <SettingsPlatformGate sectionId="workspace">
                                <SettingsWorkspacePage />
                            </SettingsPlatformGate>
                        ),
                    },
                    {
                        path: "templates",
                        element: <SettingsTemplatesPage />,
                    },
                    {
                        path: "variables",
                        element: (
                            <SettingsPlatformGate sectionId="variables">
                                <SettingsVariablesPage />
                            </SettingsPlatformGate>
                        ),
                    },
                    {
                        path: "migration",
                        element: (
                            <SettingsPlatformGate sectionId="migration">
                                <SettingsMigrationPage />
                            </SettingsPlatformGate>
                        ),
                    },
                    {
                        path: "*",
                        element: <SettingsNotFoundPage />,
                    },
                ],
            },
            {
                path: "templates/:templateId",
                element: <TemplatePage />,
            },
            {
                path: "migrate",
                element: <MigratePage />,
            },
            {
                path: "groups",
                element: <GroupsListPage />,
            },
            {
                path: "groups/:groupId",
                element: <GroupDetailPage />,
            },
            {
                path: "calendar",
                element: <CalendarPage />,
            },
            { path: "views", element: <ViewsListPage /> },
            {
                path: "views/:viewId",
                element: <ViewDetailPage />,
                errorElement: <RouteErrorBoundary />,
            },
            {
                path: "oauth/callback",
                element: !FEATURES.ai || isMobile() ? <Navigate to="/" replace /> : <OAuthCallbackPage />,
            },
            { path: "chat", element: !FEATURES.ai || isMobile() ? <Navigate to="/" replace /> : <ChatPage /> },
            {
                path: "terminal/:sessionId",
                element: !FEATURES.terminal || isMobile() ? <Navigate to="/" replace /> : <TerminalPage />,
            },
            { path: "folder", element: isMobile() ? <Navigate to="/" replace /> : <FolderWorkspacePage /> },
            {
                path: "examples",
                children: [
                    {
                        index: true,
                        element: <ExamplesPage />,
                    },
                    {
                        path: "math",
                        element: <MathExamplePage />,
                    },
                    {
                        path: "uuid",
                        element: <UuidExamplePage />,
                    },
                    {
                        path: "eval",
                        element: FEATURES.codeExecution ? <EvalExamplePage /> : <Navigate to="/examples" replace />,
                    },
                    {
                        path: "expr",
                        element: <ExprExamplePage />,
                    },
                    {
                        path: "money",
                        element: <MoneyExamplePage />,
                    },
                    {
                        path: "table",
                        element: <TableExamplePage />,
                    },
                    {
                        path: "copy",
                        element: <CopyExamplePage />,
                    },
                    {
                        path: "code-run",
                        element: FEATURES.codeExecution ? <CodeRunExamplePage /> : <Navigate to="/examples" replace />,
                    },
                ],
            },
        ],
    },
]);
