# K06: Remaining picker sources

**Track:** keyboard layout. **Depends on:** [K04](K04-picker-core.md). **Size:** L. Can ship as several pull requests.

## Goal

Everything in the sidebar panes and the context pane can be reached from the picker, so K07 can remove them.

## Today

The panes are in `app/components/sidebar/`, `app/components/note-list/note-list-sidebar.tsx` and `app/components/context-pane.tsx`.

## Do

| Source | Replaces | Item actions |
|---|---|---|
| Headings of this note | `app/components/table-of-contents.tsx`, "On this page" | Jump |
| Links: outgoing, incoming, file references, unresolved, unlinked mentions | `context-pane.tsx` and the list under the note in `app/pages/note.page.tsx` | Open, create the missing note, turn a mention into a link |
| Tags, then notes with that tag | `tags-pane.tsx` | Open the tag page |
| Favorites | `note-list-sidebar.tsx` | Remove from favorites |
| Groups, then their notes | `groups-pane.tsx` | Open the group page, add this note |
| Views | Activity bar | Open |
| Templates | `templates-pane.tsx` | Create a note, edit, delete |
| Read it later | `note-list-sidebar.tsx` | Open, open the original page |
| Chats, where AI is available | `chat-sidebar-content.tsx` | Open, new chat |
| Trash | `trash-pane.tsx` | Restore, empty trash with confirmation |

Also:

1. **Save as View.** In the notes picker, filter words without search text can be saved as a View. Move the logic out of `search-pane.tsx`, and keep its rule that text searches can't be saved.
2. **Note info.** A small dialog with the Properties and Tags sections of the context pane, opened with `Ctrl/Cmd+;` `m` `i`.
3. Move logic worth keeping from the panes into `lib/` with its tests, so K07 only deletes components.

## Don't

- Don't delete the panes yet. K07 does that.
- Don't load all content for a source that needs only titles. Links and mentions do need it: use `useNoteContents` while the picker is open.

## Done when

- Every row in the "Sidebar panes" and "Context pane" parts of the [V2.md table](../../V2.md#where-each-removed-control-goes) works from the keyboard.
- Moving through headings or links previews them without changing the saved scroll position.

## Tests

- Browser: the same checks as `tests/e2e/note-links.spec.ts`, `tests/e2e/actionable-connections.spec.ts`, `tests/e2e/favorites.spec.ts`, `tests/e2e/trash.spec.ts` and `tests/e2e/search-views.spec.ts`, done through the picker. The old checks stay until K07.
- Native: the equivalent of `tests/native/context-pane.spec.ts`.
