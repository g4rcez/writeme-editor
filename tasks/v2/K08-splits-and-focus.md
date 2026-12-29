# K08: Keyboard splits and focus

**Track:** keyboard layout. **Depends on:** [K07](K07-layout-swap.md). **Size:** M

## Goal

Split the editor, move between splits and close them from the keyboard. Splits survive a reload, and focus is always somewhere useful.

## Today

- `app/hooks/use-editor-panes.ts` keeps splits in memory, per note, up to four. They're gone after a reload.
- `lib/editor-tab-drag.ts` already has the layout tree and its split and cleanup functions.
- `app/components/editor-panes.tsx` draws the splits. Each has its own tabs, menu and note selector.
- Splits hold only text notes, not drawings, PDFs, task boards or meetings.

## Do

1. Move split state to a store, saved per workspace. On load, drop notes that no longer exist.
2. Add the `w` commands from [V2.md](../../V2.md#sequences-after-ctrlcmd): split right, split down, move focus by direction, resize, make equal, close. Moving by direction uses positions on screen, not the order of creation.
3. A new split shows the current note. The picker's `Ctrl/Cmd+Enter` opens the chosen note in a split.
4. Simplify each split's header to its tabs, and mark the active split clearly.
5. **Focus rule:** when a picker, dialog, menu or the explorer closes, focus goes back to the active editor with its caret. Write one helper and use it everywhere.

## Don't

- Don't let the same note in two splits overwrite itself. Test editing in both.
- Don't raise the limit of four splits in this task.

## Done when

- Two notes can be opened side by side, edited, resized and closed without the mouse.
- A reload brings back the same splits, notes and active split.
- After closing any overlay, typing goes into the note.

## Tests

- Unit: focus by direction, restoring with missing notes.
- Browser: extend `tests/e2e/editor-workbench.spec.ts`, `tests/e2e/editor-tab-drag.spec.ts` and `tests/e2e/editor-layout.spec.ts`.
