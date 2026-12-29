# E06: Block actions

**Track:** editor. **Depends on:** [E03](E03-text-blocks.md), [K01](K01-command-registry.md). **Size:** L

## Goal

The Notion part of the editor: insert, select, move, duplicate and change blocks, with the mouse or only the keyboard.

## Today

- `app/extensions/slash-command.tsx`: the slash menu, with its full list of blocks.
- `app/extensions/block-actions.ts`: the drag handle menu and conversions. Described in `docs/editor-block-actions.md`.
- `app/components/formatting-toolbar.tsx`: the toolbar on selected text.

## Do

1. Define a block as a range of whole lines from the syntax tree: paragraph, heading, list item with its children, callout, table, code block and so on. Write this once and use it for every action.
2. Register each action as a command: insert each block type, select block, extend selection to the next block, move up and down, duplicate, delete, turn into, copy link to block.
3. Give the frequent ones shortcuts that don't clash with the command list. Suggestion: `Alt+Arrow` to move and Escape to select the current block. Check both against macOS text shortcuts and Vim mode, where Escape belongs to Vim.
4. Slash menu: same entries as today, filtered as you type. Its `items()` must never throw.
5. Drag handle and menu with the same actions. Dragging a list item takes its children along.
6. Formatting toolbar and shortcuts (bold, italic, underline, code, strikethrough, highlight, headings, lists). Applying one twice removes it.

## Don't

- Don't add blocks that don't exist today.

## Done when

- Every action in the block menu can be run with a shortcut or from the commands picker.
- Moving a block and moving it back leaves the file unchanged.
- One undo reverts one action.

## Tests

- Unit: block ranges and conversions, with the cases of `app/extensions/block-actions.test.ts`.
- Browser: `tests/e2e/block-actions.spec.ts` and `tests/e2e/slash-command-flip.spec.ts` in `live` mode, plus a keyboard-only run.
