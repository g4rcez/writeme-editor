# K03: Key hints

**Track:** keyboard layout. **Depends on:** [K02](K02-key-sequences.md). **Size:** S

## Goal

Nobody has to memorize sequences. Pause after `Ctrl/Cmd+;` and a small panel shows what each next key does, like which-key in Neovim.

## Today

- `app/tutorial/shortcuts-commands.tsx` shows a full list in a dialog.
- `app/components/keyboard-click-hints.tsx` labels visible buttons with letters (`Ctrl/Cmd+/`). It's a different feature and stays.

## Do

1. After about 400 ms in an unfinished sequence, show a panel above the bottom edge with the possible next keys. Each shows the command title, or the group name if more keys follow.
2. Hide commands whose `when` is false.
3. Update the panel as keys are typed. Backspace goes up one level and Escape closes it.
4. `Ctrl/Cmd+;` `?` opens a searchable list of all commands and keys. Reuse the data and dialog of `shortcuts-commands.tsx`.
5. Rows can be clicked, so the panel also teaches mouse users.

## Don't

- Don't delay a sequence typed quickly. The panel must never appear in that case.
- Don't take focus away from the editor.

## Done when

- Typing a whole sequence quickly never shows the panel.
- Screen readers hear the options when the panel opens.
- The panel fits at 200% zoom and in a 768 px wide window.

## Tests

- Browser: the panel appears after a pause, narrows per key, and doesn't appear for fast typing. `tests/e2e/escape-layers.spec.ts` covers Escape.
