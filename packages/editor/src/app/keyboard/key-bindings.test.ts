import { describe, expect, it } from "vitest";
import type { AppCommand } from "./command-types";
import {
    effectiveSequence,
    effectiveShortcuts,
    findKeyConflicts,
    sequenceEntries,
    sequenceKeyOf,
    validateSequence,
} from "./key-bindings";

const command = (id: string, extra: Partial<AppCommand> = {}): AppCommand => ({
    id,
    title: id,
    description: id,
    group: "Actions",
    run: () => undefined,
    ...extra,
});

const commands = [
    command("notes.find", { shortcuts: ["Mod+K"], sequence: "f f" }),
    command("tabs.open", { shortcuts: ["Mod+T"], sequence: "f b" }),
    command("palette.open", { sequence: "p" }),
    command("plain"),
];

describe("key bindings", () => {
    it("uses the keys of the command unless the user changed them", () => {
        expect(effectiveShortcuts(commands[0]!, {})).toEqual(["Mod+K"]);
        expect(effectiveShortcuts(commands[0]!, { "notes.find": { shortcuts: ["Mod+J"] } })).toEqual(["Mod+J"]);
        expect(effectiveShortcuts(commands[0]!, { "notes.find": { shortcuts: [] } })).toEqual([]);
        expect(effectiveSequence(commands[0]!, {})).toBe("f f");
        expect(effectiveSequence(commands[0]!, { "notes.find": { sequence: "x" } })).toBe("x");
        expect(effectiveSequence(commands[0]!, { "notes.find": { sequence: null } })).toBeNull();
        expect(effectiveSequence(commands[0]!, { "notes.find": { shortcuts: [] } })).toBe("f f");
    });

    it("lists the sequences of commands that have one", () => {
        expect(sequenceEntries(commands, {})).toEqual([
            { keys: ["f", "f"], commandId: "notes.find" },
            { keys: ["f", "b"], commandId: "tabs.open" },
            { keys: ["p"], commandId: "palette.open" },
        ]);
        expect(sequenceEntries(commands, { "tabs.open": { sequence: null } }).map((entry) => entry.commandId)).toEqual([
            "notes.find",
            "palette.open",
        ]);
    });

    it("writes the keys of a sequence the way a user types them", () => {
        const base = { ctrlKey: false, metaKey: false, altKey: false };
        expect(sequenceKeyOf({ ...base, key: "F" })).toBe("f");
        expect(sequenceKeyOf({ ...base, key: " " })).toBe("Space");
        expect(sequenceKeyOf({ ...base, key: "?" })).toBe("?");
        expect(sequenceKeyOf({ ...base, key: "ArrowDown" })).toBe("ArrowDown");
        expect(sequenceKeyOf({ ...base, key: "Shift" })).toBeNull();
        expect(sequenceKeyOf({ ...base, ctrlKey: true, key: "f" })).toBeNull();
        expect(sequenceKeyOf({ ...base, altKey: true, key: "f" })).toBeNull();
    });

    it("finds the commands that use a shortcut", () => {
        expect(findKeyConflicts(commands, {}, "plain", { shortcut: "mod+k" }).map((item) => item.id)).toEqual([
            "notes.find",
        ]);
        expect(findKeyConflicts(commands, {}, "notes.find", { shortcut: "Mod+K" })).toEqual([]);
        expect(findKeyConflicts(commands, { "notes.find": { shortcuts: [] } }, "plain", { shortcut: "Mod+K" })).toEqual(
            [],
        );
    });

    it("finds the commands that use a sequence, or the start of one", () => {
        const ids = (candidate: string, from = "plain") =>
            findKeyConflicts(commands, {}, from, { sequence: candidate }).map((item) => item.id);

        expect(ids("f f")).toEqual(["notes.find"]);
        expect(ids("f")).toEqual(["notes.find", "tabs.open"]);
        expect(ids("p x")).toEqual(["palette.open"]);
        expect(ids("f x")).toEqual([]);
        expect(ids("f f", "notes.find")).toEqual([]);
    });

    it("checks that a sequence can be typed", () => {
        expect(validateSequence("f r")).toBeNull();
        expect(validateSequence("")).toBeNull();
        expect(validateSequence("g Enter")).toBeNull();
        expect(validateSequence("?")).toBeNull();
        expect(validateSequence("a b c d e")).toMatch(/at most four/);
        expect(validateSequence("F r")).toMatch(/not a key/);
        expect(validateSequence("ff r")).toMatch(/not a key/);
    });
});
