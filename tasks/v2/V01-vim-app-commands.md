# V01: App commands from Vim

**Track:** Vim, optional. **Depends on:** [K02](K02-key-sequences.md). **Size:** M

## Goal

With Vim mode on, the leader key in normal mode opens the same sequences as `Ctrl/Cmd+;`. So `<space>ff` finds a note. App shortcuts also work in normal mode.

## Today

- Formatted notes use a hand-written Vim layer, `app/extensions/neovim/`. In normal and visual mode it swallows every `Ctrl` key, even ones it doesn't use. On Windows and Linux, where app shortcuts use `Ctrl`, they stop working.
- Markdown notes use `@replit/codemirror-vim`.
- The leader is set in `init.ts` and defaults to space. `app/vim/configuration.ts` has the option.

## Do

1. Add a way to ask either engine: is Vim on, which mode, and is it waiting for more keys? Use `neovim.getState()` (`mode`, `pending`) for formatted notes and `getCM(view).state.vim` for CodeMirror.
2. In normal and visual mode, when nothing is pending, the leader starts a K02 sequence. Everything after that is K02's code, including key hints.
3. Don't start one while Vim waits for a character or motion, as in `f<space>`, `r<space>`, `d<space>` or a search prompt.
4. A user's own `<leader>` mapping in `init.ts` wins over an app sequence with the same keys.
5. Let app shortcuts through when Vim doesn't use the key. Vim keeps `Ctrl+R`, `Ctrl+D`, `Ctrl+U`, `Ctrl+W` and the others it supports. Write the list down in `docs/editor/neovim.md`.

## Don't

- Don't change the behavior of `Ctrl/Cmd+;`, or anything for users with Vim mode off.

## Done when

- `<space>ff`, `<space>fg` and `<space>bd` work in both editors.
- In insert mode, space always types a space, with no delay.
- `Ctrl+K`, `Ctrl+T` and `Ctrl+Shift+P` work in normal mode on Windows and Linux.

## Tests

- Unit: the leader in every mode and every pending state, for both engines.
- Browser: extend `tests/e2e/neovim.spec.ts`. K tests still pass with Vim off.
