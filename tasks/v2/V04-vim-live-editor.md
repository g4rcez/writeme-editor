# V04: Vim in the live editor

**Track:** Vim, optional. **Depends on:** [E02](E02-live-core.md). Parts that involve blocks follow [E03](E03-text-blocks.md), [E04](E04-widgets.md) and [E05](E05-tables.md) as they land. **Size:** L. Can ship as several pull requests.

## Goal

Vim in `live` mode feels like Neovim, even though the text is rendered.

## Today

- The Vim layer for formatted notes has no macros, named registers, visual block or regular expression search. `docs/editor/neovim.md` lists what it supports.
- `live` mode uses `@replit/codemirror-vim`, which has those features. Check each one against the installed version before promising it.

## Do

1. **Hidden characters.** Moving onto a rendered element shows its Markdown, so `x`, `cw`, `ci*` and `f[` act on characters you can see.
2. **Screen lines.** `j` and `k` move by text line and `gj` `gk` by screen line. Headings and wrapped lines must not skip or repeat.
3. **Widgets and tables.** `j` and `k` stop on a block once, Enter or `i` goes in, Escape comes out. `dd` on a block deletes all of it.
4. **Text objects.** Add the ones that suit Markdown: heading section, list item, code block, callout, table cell.
5. **Links and jumps.** `gd` follows the link under the caret, `<C-o>` and `<C-i>` go back and forward, also between notes.
6. **Jump to visible text.** `s` plus two characters labels the matches on screen, like flash.nvim.
7. **Clipboard.** `"+` and `"*` use the system clipboard.
8. Commands `:w`, `:q`, `:wq`, `:bd`, `:e name`, `:vs` and `:sp` run app commands.

## Don't

- Don't slow down typing or rendering for users with Vim mode off.
- Don't add features to the old Vim layer in `app/extensions/neovim/`. E10 deletes it.

## Done when

- Every row in `docs/editor/neovim.md` works in `live` mode, or the document says why not.
- A macro recorded on one list item replays correctly on the next ten.
- The mode shows in the status line, and the caret shape matches the mode.

## Tests

- Unit: motions over each rendered element.
- Browser: the scenarios of `tests/e2e/neovim.spec.ts` in `live` mode, plus macros, registers, visual block and search.
