import { beforeEach, describe, expect, it, vi } from "vitest";
import { pickerDispatch, usePickerStore } from "./picker-store";

const state = () => usePickerStore.getState();

describe("picker store", () => {
    beforeEach(() => pickerDispatch.close());

    it("opens a source with its text", () => {
        pickerDispatch.open("recent", "plan");

        expect(state()).toMatchObject({ open: true, source: "recent", query: "plan" });
    });

    it("closes when the same source is asked for again, and switches when another is", () => {
        pickerDispatch.toggle("notes");
        pickerDispatch.setQuery("plan");
        pickerDispatch.toggle("tabs");
        expect(state()).toMatchObject({ open: true, source: "tabs", query: "plan" });

        pickerDispatch.toggle("tabs");
        expect(state().open).toBe(false);
    });

    it("starts with no text when it was closed", () => {
        pickerDispatch.open("notes", "old text");
        pickerDispatch.close();
        pickerDispatch.toggle("tabs");

        expect(state().query).toBe("");
    });

    it("resumes the search it was closed with", () => {
        pickerDispatch.open("commands", "theme");
        pickerDispatch.close();
        pickerDispatch.open("notes");
        pickerDispatch.close();
        pickerDispatch.setQuery("");

        pickerDispatch.open("commands", "theme");
        pickerDispatch.close();
        pickerDispatch.resume();

        expect(state()).toMatchObject({ open: true, source: "commands", query: "theme" });
    });

    it("resumes on notes when nothing was searched", async () => {
        vi.resetModules();
        const fresh = await import("./picker-store");

        fresh.pickerDispatch.resume();

        expect(fresh.usePickerStore.getState()).toMatchObject({ open: true, source: "notes", query: "" });
    });
});
