/** The name of the keys that start a group of sequences, shown in the key hints. */
export const SEQUENCE_GROUP_LABELS: Readonly<Record<string, string>> = {
    f: "Find",
    n: "New",
    g: "Go to",
    m: "This note",
    b: "Tabs",
    w: "Splits",
};

export const sequenceGroupLabel = (keys: ReadonlyArray<string>): string | null =>
    SEQUENCE_GROUP_LABELS[keys.join(" ")] ?? null;
