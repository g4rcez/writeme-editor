import { globalDispatch } from "@/store/global.store";
import type { Note } from "@/store/note";
import type { PickerItem, PickerSource } from "../types";
import { fuzzyFilter } from "./fuzzy-filter";
import { isListedNote, noteItem } from "./note-items";
import { notifyDone, reportFailure } from "./notify";

export const groupsSource: PickerSource = {
    id: "groups",
    label: "Groups",
    dialogName: "Note groups",
    placeholder: "Find a group…",
    empty: (_query, env) => (env.scope?.kind === "group" ? "This group has no notes yet." : "No groups yet. Make one on the Groups page."),
    items(query, env) {
        const { navigate } = env.commandContext;
        const notes = new Map<string, Note>(env.notes.map((note) => [note.id, note]));
        if (env.scope?.kind === "group") {
            const scope = env.scope;
            const members = env.noteGroupMembers.filter((member) => member.groupId === scope.id).toSorted((a, b) => a.order - b.order);
            const items = members.flatMap((member): Array<PickerItem> => {
                const note = notes.get(member.noteId);
                if (!note || !isListedNote(note)) {return [];}
                const item = noteItem(note, env);
                return [
                    {
                        ...item,
                        actions: [
                            {
                                id: "remove",
                                label: "remove from the group",
                                code: "KeyX",
                                key: "Alt+X",
                                run: async () => {
                                    try {
                                        await globalDispatch.removeNoteFromGroup(scope.id, note.id);
                                        notifyDone(`Removed from ${scope.label}.`);
                                    } catch (error) {
                                        reportFailure(error, "Could not remove the note from the group.");
                                    }
                                },
                            },
                        ],
                    },
                ];
            });
            return fuzzyFilter(items, query);
        }
        const items: Array<PickerItem> = env.noteGroups.map((group) => {
            const count = env.noteGroupMembers.filter((member) => member.groupId === group.id).length;
            const current = env.note;
            return {
                id: `group:${group.id}`,
                title: group.title,
                subtitle: group.description ?? undefined,
                tag: `${count}`,
                enter: { kind: "group", id: group.id, label: group.title },
                actions: [
                    { id: "page", label: "open the group page", code: "KeyO", key: "Alt+O", run: () => navigate(`/groups/${group.id}`) },
                    ...(current
                        ? [
                              {
                                  id: "add",
                                  label: "add this note",
                                  code: "KeyA",
                                  key: "Alt+A",
                                  run: async () => {
                                      try {
                                          await globalDispatch.addNoteToGroup(group.id, current.id);
                                          notifyDone(`Added to ${group.title}.`);
                                      } catch (error) {
                                          reportFailure(error, "Could not add the note to the group.");
                                      }
                                  },
                              },
                          ]
                        : []),
                ],
                run: () => navigate(`/groups/${group.id}`),
            };
        });
        return fuzzyFilter(items, query);
    },
};
