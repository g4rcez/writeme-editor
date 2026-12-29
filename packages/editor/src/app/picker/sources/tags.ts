import type { Note } from "@/store/note";
import type { PickerItem, PickerSource } from "../types";
import { fuzzyFilter } from "./fuzzy-filter";
import { isListedNote, noteItem } from "./note-items";

export const tagsSource: PickerSource = {
    id: "tags",
    label: "Tags",
    dialogName: "Tags",
    placeholder: "Find a tag…",
    empty: (_query, env) => {
        if (env.scope?.kind === "tag") {return "No notes have this tag.";}
        return env.data.loaded ? "No tags yet. Write #tag in a note to make one." : "Loading tags…";
    },
    items(query, env) {
        const { navigate } = env.commandContext;
        if (env.scope?.kind === "tag") {
            const scope = env.scope;
            const group = env.data.tags.find((candidate) => candidate.tag === scope.id);
            const notes = new Map<string, Note>(env.notes.map((note) => [note.id, note]));
            const items = (group?.noteIds ?? []).flatMap((id) => {
                const note = notes.get(id);
                return note && isListedNote(note) ? [noteItem(note, env)] : [];
            });
            return fuzzyFilter(items, query);
        }
        const items: Array<PickerItem> = env.data.tags.map(({ tag, noteIds }) => ({
            id: `tag:${tag}`,
            title: `#${tag}`,
            tag: `${noteIds.length}`,
            enter: { kind: "tag", id: tag, label: `#${tag}` },
            actions: [
                {
                    id: "page",
                    label: "open the tag page",
                    code: "KeyO",
                    key: "Alt+O",
                    run: () => navigate(`/tags/${encodeURIComponent(tag)}`),
                },
            ],
            run: () => navigate(`/tags/${encodeURIComponent(tag)}`),
        }));
        return fuzzyFilter(items, query);
    },
};
