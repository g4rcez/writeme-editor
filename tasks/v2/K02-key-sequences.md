# K02: Key sequences and key editor

**Track:** keyboard layout. **Depends on:** [K01](K01-command-registry.md). **Size:** M

## Goal

`Ctrl/Cmd+;` starts a short key sequence from anywhere in the app, such as `Ctrl/Cmd+;` `f` `r` for recent notes. Users can change any key in Settings.

## Today

- `lib/hotkeys.ts` matches single key presses only.
- It listens in the bubble phase, so an editor, dialog or terminal can take a key first.
- `app/components/shortcut-recorder.tsx` records one shortcut. It's used only for the desktop-wide shortcuts.

## Do

1. Add a sequence resolver in `app/keyboard/` *(new)*:
   - `Ctrl/Cmd+;` starts it, in the capture phase, from the editor, inputs, dialogs and terminal alike.
   - While active, it takes every key until a command matches, the keys match nothing, or Escape is pressed.
   - It gives up after a timeout only once no hint is showing (see K03).
   - It ignores `event.isComposing` and repeated keys.
2. Publish the keys typed so far in a small store, for the status line (K07) and key hints (K03).
3. Return focus and the text selection to where they were when a sequence ends without a command.
4. Add `keyOverrides` to `store/settings.schema.ts`: command id to a list of keys. An empty list removes the key.
5. Turn the Shortcuts settings page into a key editor: search, record a shortcut or sequence, reset one or all, and show which command already uses the chosen keys.

## Don't

- Don't read Vim state or add a Vim leader key. That is [V01](V01-vim-app-commands.md).
- Don't allow a plain letter as the first key of a sequence. It would break typing.

## Done when

- Every sequence in [V2.md](../../V2.md#sequences-after-ctrlcmd) runs its command from the editor, the note title, an open dialog and a terminal tab.
- `Ctrl/Cmd+;` also works in a formatted note with Vim mode on, in any mode.
- No key of a sequence ends up as text in the note.
- A changed key works immediately, survives a reload, and shows everywhere the old key did.
- It works on keyboard layouts where `;` needs Shift or sits on another key, such as Brazilian ABNT2 and German. Test with `event.code` and `event.key`, and offer a different starting chord in Settings.

## Tests

- Unit: resolver with prefixes, mismatch, timeout, Escape and composition.
- Browser: a new spec for sequences from each kind of focus, and overrides after reload. Extend `tests/e2e/settings.spec.ts`.
