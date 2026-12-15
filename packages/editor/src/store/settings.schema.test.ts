import { describe, expect, it } from "vitest";
import { SettingsSchema } from "./settings.schema";

describe("Read It Later feed settings", () => {
    it("defaults to no subscribed feeds for existing settings", () => {
        expect(SettingsSchema.parse({}).readItLaterFeeds).toEqual([]);
    });

    it("accepts safe HTTP feeds and rejects unsupported or credentialed URLs", () => {
        const feed = {
            id: "feed-1",
            title: "Example feed",
            lastFetchedAt: null,
        };

        expect(
            SettingsSchema.parse({ readItLaterFeeds: [{ ...feed, url: "https://example.com/feed.xml" }] })
                .readItLaterFeeds,
        ).toMatchObject([{ ...feed, url: "https://example.com/feed.xml" }]);
        expect(() =>
            SettingsSchema.parse({ readItLaterFeeds: [{ ...feed, url: "file:///tmp/feed.xml" }] }),
        ).toThrow();
        expect(() =>
            SettingsSchema.parse({ readItLaterFeeds: [{ ...feed, url: "https://user:pass@example.com/feed.xml" }] }),
        ).toThrow();
    });
});

describe("key settings", () => {
    it("starts sequences with Mod+; and changes no key for existing settings", () => {
        const settings = SettingsSchema.parse({});

        expect(settings.sequenceChord).toBe("Mod+;");
        expect(settings.keyOverrides).toEqual({});
    });

    it("keeps the keys a user changed", () => {
        const overrides = { "notes.find": { shortcuts: ["Mod+J"], sequence: "f x" }, "tabs.open": { shortcuts: [] } };

        expect(SettingsSchema.parse({ keyOverrides: overrides }).keyOverrides).toEqual(overrides);
        expect(SettingsSchema.parse({ keyOverrides: { "tabs.open": { sequence: null } } }).keyOverrides).toEqual({
            "tabs.open": { sequence: null },
        });
    });

    it("rejects keys that are not text", () => {
        expect(() => SettingsSchema.parse({ keyOverrides: { a: { shortcuts: [1] } } })).toThrow();
        expect(() => SettingsSchema.parse({ sequenceChord: "" })).toThrow();
    });
});
