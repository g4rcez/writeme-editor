import { describe, expect, it } from "vitest";
import { sequenceOptions, stepSequence } from "./sequence-resolver";

const entries = [
    { keys: ["f", "f"], commandId: "notes.find" },
    { keys: ["f", "b"], commandId: "tabs.open" },
    { keys: ["f", "t", "a"], commandId: "tags.all" },
    { keys: ["p"], commandId: "palette.open" },
];

describe("stepSequence", () => {
    it("waits while keys can still lead to a command", () => {
        expect(stepSequence(entries, [], "f")).toEqual({ kind: "pending", keys: ["f"] });
        expect(stepSequence(entries, ["f"], "t")).toEqual({ kind: "pending", keys: ["f", "t"] });
    });

    it("runs the command when the keys are complete", () => {
        expect(stepSequence(entries, ["f"], "b")).toEqual({ kind: "match", keys: ["f", "b"], commandId: "tabs.open" });
        expect(stepSequence(entries, [], "p")).toEqual({ kind: "match", keys: ["p"], commandId: "palette.open" });
        expect(stepSequence(entries, ["f", "t"], "a")).toMatchObject({ kind: "match", commandId: "tags.all" });
    });

    it("misses when no command starts with the keys", () => {
        expect(stepSequence(entries, [], "z").kind).toBe("miss");
        expect(stepSequence(entries, ["f"], "z").kind).toBe("miss");
        expect(stepSequence([], [], "f").kind).toBe("miss");
    });
});

describe("sequenceOptions", () => {
    it("lists the next keys, with the command when a key ends a sequence", () => {
        expect(sequenceOptions(entries, [])).toEqual([
            { key: "f", commandId: null },
            { key: "p", commandId: "palette.open" },
        ]);
        expect(sequenceOptions(entries, ["f"])).toEqual([
            { key: "b", commandId: "tabs.open" },
            { key: "f", commandId: "notes.find" },
            { key: "t", commandId: null },
        ]);
        expect(sequenceOptions(entries, ["f", "z"])).toEqual([]);
    });
});
