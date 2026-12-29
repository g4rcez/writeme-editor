# K04: Picker core and first sources

**Track:** keyboard layout. **Depends on:** [K01](K01-command-registry.md). **Size:** L

## Goal

One fast picker, in the spirit of telescope and snacks-picker, for everything you can open. This task builds the picker and its first four sources: notes, recent notes, open tabs and commands.

## Today

- `app/commander.tsx` uses `CommandPalette` from `@g4rcez/components` for notes, tabs and commands.
- `app/components/recent-notes-dialog.tsx` is a second, separate list. `app/components/directory-browser-dialog.tsx` is a third, for files on disk.
- `lib/note-search.ts` has fuzzy scoring, but returns no match positions.
- `CommandPalette` supports a preview. However, it ranks results itself, renders every row, and registers `Mod+K` and every item's shortcut on its own.
- **Bug:** because the palette only mounts after its first opening (`app/components/lazy-when-open.tsx`), `Ctrl/Cmd+K` does nothing after startup until the palette was opened some other way. After that it opens the general palette, not the notes list its buttons promise. Confirmed in a browser test on v2.24.0.

## Do

1. Decide first whether to extend `CommandPalette` in `@g4rcez/components` or build the picker from its `Modal` and `Input`. It needs outside ranking, virtual rows (`@tanstack/react-virtual` is installed), async results, and no key registration of its own.
2. Define a source: `id`, `title`, `items(query, signal)`, `row`, `preview`, `actions`. A source must not throw; it shows its error in the list.
3. Build the picker:
   - Arrows and `Ctrl+J` / `Ctrl+K` move, Enter opens, `Ctrl/Cmd+Enter` opens in a split, Tab marks several items, Escape closes.
   - Item actions such as rename, favorite and delete are listed in a footer with their keys.
   - Matched letters are highlighted.
   - "Resume last search" reopens the last picker with its text and position.
4. Rank by fuzzy score plus how often and how recently a note was opened. Store opens per workspace. With no text, show the most used first.
5. Preview notes as read-only Markdown text in CodeMirror, not through Tiptap: `lib/note-preview.ts` needs an open Tiptap editor. Load the content with `repositories.notes.getOne(id)`, because listed notes can be stubs.
6. Notes source: filter words `tag:`, `type:`, `in:`, `after:` and `before:`, using `lib/note-search-filters.ts`, plus a sort switch (best match, created, edited, name).
7. Bind `Ctrl/Cmd+K`, `Ctrl/Cmd+T` and `Ctrl/Cmd+Shift+P` from the command list, so they work right after startup.
8. Remove `commander.tsx` and `recent-notes-dialog.tsx`. Keep the floating editor's palette working.

## Don't

- Don't load every note's content to show the list.
- Don't add `h j k l` navigation without a modifier. That is [V03](V03-vim-lists.md).

## Done when

- With 5,000 notes, results for a typed letter appear within 50 ms on the development machine.
- `Ctrl/Cmd+K` works as the first action after startup.
- Focus returns to the same place in the note after Escape.
- The list works with a screen reader (combobox and listbox roles).

## Tests

- Unit: ranking, filter words, match positions, and a source that fails.
- Browser: extend `tests/e2e/note-finding.spec.ts`. Update tests that use the old palette and recent-notes dialog.
