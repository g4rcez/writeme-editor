import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uiDispatch, useUIStore } from "./ui.store";

const storageKey = "WRITEME_UI_SETTINGS";

describe("UI store update isolation", () => {
    beforeEach(() => {
        uiDispatch.setContentWidth("medium");
        uiDispatch.setExplorerOpen(true);
        uiDispatch.clearError();
        uiDispatch.setParsingContent(false);
        uiDispatch.setEditorSaveStatus("saved");
    });

    afterEach(() => vi.restoreAllMocks());

    it("does not persist transient editor or dialog updates", () => {
        const write = vi.spyOn(Storage.prototype, "setItem");
        uiDispatch.setEditorSaveStatus("unsaved", "transient-note");
        uiDispatch.setParsingContent(true);
        uiDispatch.setError("Save failed");
        uiDispatch.openFindReplace();
        uiDispatch.closeFindReplace();
        expect(write).not.toHaveBeenCalled();
    });

    it("persists changed preferences once, without transient state", () => {
        const write = vi.spyOn(Storage.prototype, "setItem");
        uiDispatch.setContentWidth("wide");
        uiDispatch.setContentWidth("wide");
        uiDispatch.setEditorSaveStatus("saving", "persist-note");
        expect(write).toHaveBeenCalledTimes(1);
        expect(write).toHaveBeenCalledWith(storageKey, JSON.stringify({
            contentWidth: "wide",
            explorerOpen: true,
            sidebarSections: { workspace: true, recent: true, files: true },
        }));
        uiDispatch.setExplorerOpen(false);
        expect(JSON.parse(localStorage.getItem(storageKey) ?? "{}")).toEqual({
            contentWidth: "wide",
            explorerOpen: false,
            sidebarSections: { workspace: true, recent: true, files: true },
        });
    });

    it("remembers which sidebar sections are folded", async () => {
        uiDispatch.toggleSidebarSection("recent");
        expect(JSON.parse(localStorage.getItem(storageKey) ?? "{}").sidebarSections).toEqual({
            workspace: true,
            recent: false,
            files: true,
        });
        vi.resetModules();

        const { useUIStore: fresh } = await import("./ui.store");

        expect(fresh.getState().sidebarSections.recent).toBe(false);
        expect(fresh.getState().sidebarSections.files).toBe(true);
        uiDispatch.toggleSidebarSection("recent");
    });

    it("keeps the state and status map unchanged for repeated save statuses", () => {
        uiDispatch.setEditorSaveStatus("unsaved", "repeated-note");
        const previous = useUIStore.getState();
        uiDispatch.setEditorSaveStatus("unsaved", "repeated-note");
        expect(useUIStore.getState()).toBe(previous);
    });

    it("keeps the per-note map stable when only the aggregate status changes", () => {
        uiDispatch.setEditorSaveStatus("saved", "first-note");
        uiDispatch.setEditorSaveStatus("unsaved", "second-note");
        const statuses = useUIStore.getState().noteSaveStatuses;
        uiDispatch.setEditorSaveStatus("saved", "first-note");
        expect(useUIStore.getState().editorSaveStatus).toBe("saved");
        expect(useUIStore.getState().noteSaveStatuses).toBe(statuses);
        expect(statuses["second-note"]).toBe("unsaved");
    });

    it("does not rerender an explorer selector for save-status or parsing updates", () => {
        const selectedRender = vi.fn();
        const broadRender = vi.fn();
        function SelectedExplorer() {
            const [state] = useUIStore((state) => ({ explorerOpen: state.explorerOpen }));
            selectedRender();
            return <span>{String(state.explorerOpen)}</span>;
        }
        function BroadSubscriber() {
            useUIStore();
            broadRender();
            return null;
        }
        render(<><SelectedExplorer /><BroadSubscriber /></>);
        selectedRender.mockClear();
        broadRender.mockClear();
        act(() => uiDispatch.setEditorSaveStatus("unsaved", "render-note"));
        act(() => uiDispatch.setParsingContent(true));
        expect(broadRender).toHaveBeenCalledTimes(2);
        expect(selectedRender).not.toHaveBeenCalled();
        act(() => uiDispatch.setExplorerOpen(false));
        expect(selectedRender).toHaveBeenCalledTimes(1);
    });
});

describe("UI store first run", () => {
    afterEach(() => {
        localStorage.clear();
        vi.resetModules();
    });

    it("starts with the sidebar open", async () => {
        localStorage.clear();
        vi.resetModules();

        const { useUIStore: fresh } = await import("./ui.store");

        expect(fresh.getState().explorerOpen).toBe(true);
    });

    it("keeps the sidebar closed for someone who closed it", async () => {
        localStorage.setItem(storageKey, JSON.stringify({ contentWidth: "medium", explorerOpen: false }));
        vi.resetModules();

        const { useUIStore: fresh } = await import("./ui.store");

        expect(fresh.getState().explorerOpen).toBe(false);
    });
});
