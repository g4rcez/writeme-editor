# E03: Text blocks

**Track:** editor. **Depends on:** [E02](E02-live-core.md). **Size:** L. Can ship as several pull requests.

## Goal

Blocks whose content is text you type in work in `live` mode and keep their current Markdown form.

## Today

| Block | Markdown form | Current code |
|---|---|---|
| Task list | `- [ ]`, `- [x]` | `app/elements/task-list-item.tsx` |
| Reminder | `⏰` followed by a date and time, in a task | `app/elements/reminder.ts`, `lib/task-reminders.ts` |
| Callout | `:::type` … `:::`, and `> [!NOTE]` when reading | `app/elements/callout.tsx` |
| Toggle | `<details><summary>` | `app/elements/toggle.ts` |
| Columns | `<div data-columns="2"><div data-column>` | `app/elements/columns.ts` |
| Footnote | `[^1]` and `[^1]: text` | `app/extensions/footnotes.tsx` |
| Hashtag | `#tag` | `app/extensions/hashtag.ts` |
| Color swatch | `` `#ff0000` `` and plain `#ff0000` | `app/elements/color-code.tsx`, `app/elements/color-replacer.tsx` |
| Properties | YAML at the top | `app/elements/frontmatter.tsx`, `app/elements/properties-form.tsx` |

## Do

1. Extend the Markdown parser for the forms above. Keep the parsers separate from the rendering, so tests and other features can use them.
2. Keep the content of callouts, toggles and columns as ordinary editable text, not as an editor inside an editor.
3. Tasks: a real checkbox that changes only its own characters. `Mod+Enter` toggles, Enter continues the list, Tab and Shift+Tab indent.
4. Reminders: show as a chip and open the existing dialog, `app/components/reminder-dialog.tsx`.
5. Toggles: opening or closing one changes the file only if `formatted` mode does so today (`<details open>`).
6. Columns: side by side on wide screens, stacked on narrow ones. If columns can't be edited reliably as text, show them stacked while the caret is inside and note it in the pull request.
7. Properties: reuse the form. Editing one property must not reformat the rest of the YAML, including comments and key order.

## Don't

- Don't change how any block is stored. Notes must still open in the old editor and in Obsidian.

## Done when

- Each block can be created, edited, entered, left and deleted with the keyboard only.
- The byte-for-byte corpus test passes, with every block in the corpus.
- Incomplete blocks, such as `:::note` with no end, stay readable text and lose nothing.

## Tests

- Unit: parsers, including broken input, with the cases in `app/elements/callout.test.ts`, `app/elements/blocks.test.ts` and `app/extensions/footnotes.test.ts`.
- Browser: run the scenarios of `tests/e2e/note-blocks.spec.ts`, `tests/e2e/task-reminders.spec.ts`, `tests/e2e/editor-footnotes.spec.ts` and `tests/e2e/note-properties.spec.ts` in `live` mode too.
