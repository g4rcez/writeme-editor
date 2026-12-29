# K05: Text search source

**Track:** keyboard layout. **Depends on:** [K04](K04-picker-core.md). **Size:** L

## Goal

Search the text of all notes and jump to the matching line, like live grep in telescope.

## Today

- `app/components/sidebar/search-pane.tsx` finds notes, not lines. It loads the content of every note into the window's memory first (`useNoteContents("all")`).
- `main-process/file-search.ts` searches file *names* in the main process. It already has ignore rules, batches, cancelling and a result limit. Its channels are `fs:searchFiles:start`, `fs:searchFiles:cancel` and `fs:file-search` in `ipc/notes.ipc.ts`.

## Do

1. Define `searchNoteLines(query, options, signal)`. It sends batches of note, line number, line text and match positions.
2. Desktop with a folder workspace: search files in the main process and send back only matching lines. Build on the file walking, ignore rules, path validation and cancelling of `file-search.ts`.
3. Browser, mobile and notes that aren't files: search in the window, loading content with `ensureNoteContents()` from `lib/note-contents.ts`.
4. A folder workspace can also have unsaved changes and notes that exist only in the database. Search those in the window and merge the results without duplicates.
5. Add the picker source: results grouped by note, preview around the match, options for case, whole word and regular expression.
6. Opening a result goes to the line and selects the match, in both `formatted` and `markdown` mode.
7. Bind `Ctrl/Cmd+Shift+F` to it. Focus mode keeps its command without a key until K07 removes it.

## Don't

- Don't send whole files to the window.
- Don't let a user's regular expression freeze the app. Limit line length and total time, and cancel the previous search on every keystroke.

## Done when

- On a folder with 5,000 notes, first results show within 200 ms on the development machine, and the window's memory doesn't grow with the size of the folder.
- An invalid regular expression shows a message instead of an empty list.
- Files outside the allowed folders can't be searched.

## Tests

- Unit: matching, batching, cancelling, limits, ignored folders and path validation, beside `main-process/file-search.test.ts` and `ipc/notes.ipc.test.ts`.
- Browser: search, preview, open at the line in both modes.
- Native: the same on a folder workspace, plus a memory check with `tests/helpers/memory-harness.ts`.
