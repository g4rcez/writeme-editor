# V03: Vim keys outside the editor

**Track:** Vim, optional. **Depends on:** [K07](K07-layout-swap.md). **Size:** S

## Goal

With Vim mode on, lists and tabs respond to the keys a Vim user expects.

## Do

| Where | Keys |
|---|---|
| Explorer | `j` `k` move, `h` `l` close and open folders, `gg` `G` first and last, `/` filter, `a` new, `r` rename, `d` delete with confirmation, `y` `x` `p` copy, cut and paste, `q` close |
| Picker | Escape moves from the input to the list. There, `j` `k` `gg` `G` move, `i` or `/` returns to the input, `q` or Escape closes. |
| Notes list, Today, Open tasks, Settings sections | `j` `k` move, Enter opens |
| Tabs, in normal mode | `<C-h>` previous, `<C-l>` next |
| Splits, in normal mode | `<C-w>` then `h` `j` `k` `l` `v` `s` `q` |

Keep the keys in one place, as an extra layer over the existing list commands.

`<C-w>` deletes a word in normal mode today (`docs/editor/neovim.md`). Changing it to splits matches Neovim, but it's a visible change. Say so in the release notes.

## Don't

- Don't add any of these keys when Vim mode is off. There, typing in the explorer filters it.
- Don't make Escape in the picker need two presses for users with Vim mode off.

## Done when

- Turning Vim mode on or off changes these keys at once, without a reload.
- Keys typed into a text field are always text.

## Tests

- Browser: one test with Vim on and one with Vim off for each row of the table.
