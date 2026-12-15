import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SettingsShortcutsPage from "./settings-shortcuts.page";

vi.mock("@g4rcez/components", () => ({
    Button: ({ children }: { children: React.ReactNode }) => <button type="button">{children}</button>,
}));

vi.mock("@/app/components/settings/settings-controls", () => ({
    ShortcutSettingsControls: () => <div>Editable shortcut controls</div>,
}));

vi.mock("@/app/components/settings/key-bindings-editor", () => ({
    KeyBindingsEditor: () => <div>Editable command keys</div>,
}));

vi.mock("@/app/settings/save-settings-section", () => ({
    registerGlobalShortcuts: vi.fn(),
    saveSettingsPatch: vi.fn(),
}));

vi.mock("@/app/settings/use-settings-draft", () => ({
    useSettingsDraft: () => ({
        settings: {
            quickNoteShortcut: "CommandOrControl+Alt+N",
            mathNoteShortcut: "CommandOrControl+Alt+M",
            floatingEditorShortcut: "CommandOrControl+Alt+P",
        },
        patchSettings: vi.fn(),
    }),
}));

vi.mock("@/store/ui.store", () => ({
    uiDispatch: {
        setAlert: vi.fn(),
    },
}));

describe("SettingsShortcutsPage", () => {
    it("shows the key editor and the shortcuts that cannot change", () => {
        render(<SettingsShortcutsPage />);

        expect(screen.getByText("Editable command keys")).toBeInTheDocument();
        expect(screen.getByText("Fixed shortcuts")).toBeInTheDocument();
        expect(screen.getByText("Save current note")).toBeInTheDocument();
        expect(screen.getByText("Go to tab 1-8")).toBeInTheDocument();
        expect(screen.getByText("Go to last tab")).toBeInTheDocument();
        expect(screen.getByText("Ctrl+Shift+1-8")).toBeInTheDocument();
        expect(screen.getByText("Ctrl+Shift+9")).toBeInTheDocument();
    });
});
