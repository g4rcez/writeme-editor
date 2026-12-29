# E05: Tables

**Track:** editor. **Depends on:** [E02](E02-live-core.md). **Size:** L

## Goal

Markdown tables look and behave like tables in `live` mode, and stay clean Markdown in the file.

## Today

- Tiptap tables with `app/extensions/table-controls.ts`, `app/components/editor-table-controls.tsx` and the serializer `app/extensions/tiptap-markdown/extensions/nodes/table.ts`.
- `tests/e2e/markdown-tables.spec.ts` covers cells with pipes, spaces and line breaks. Cell content has been lost here before (`docs/reviews/pr-27/`).

## Do

1. Show a table as a grid with editable cells. Cells support the inline formatting from E02.
2. Keys: Tab and Shift+Tab move between cells, Enter moves down, arrows leave at the edges, and Tab in the last cell adds a row. Escape selects the whole table.
3. Add commands to insert, move and delete rows and columns, and to set column alignment. Register them in the command list from [K01](K01-command-registry.md) if it has landed.
4. An edit changes only the rows it touches. Aligning the columns of the Markdown text is a command, not something that happens on its own.
5. Escape `|` in cells, and keep `<br>` line breaks.
6. Tables Markdown can't express, such as merged cells in HTML, stay as HTML and are shown read-only.

## Don't

- Don't reformat a table the user hasn't edited.

## Done when

- Editing one cell changes one line of the file.
- Pasting rows from a spreadsheet creates or fills a table.
- Undo goes step by step, also across cells.
- A table with 500 rows stays responsive.

## Tests

- Unit: parsing and writing cells, including pipes, code, escapes and missing cells.
- Browser: all scenarios of `tests/e2e/markdown-tables.spec.ts` in `live` mode, plus keyboard movement.
