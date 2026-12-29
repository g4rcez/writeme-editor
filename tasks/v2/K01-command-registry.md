# K01: Command registry

**Track:** keyboard layout. **Depends on:** nothing. **Size:** L

## Goal

Every action in the app is one command in one typed list. Shortcuts, the command palette, Settings and the help screen all read from that list, so an action can't exist in one place and be missing in another.

## Today

- `app/root-layout.tsx` registers most shortcuts through `lib/hotkeys.ts`.
- `app/elements/shortcut-items.tsx` registers others through a second shortcut manager, `lib/shortcuts.ts`. Some keys (`Mod+,`) are registered in both.
- `useShortcuts` in that file registers its actions once and never updates them, so they can act on old state.
- `lib/hotkeys.ts` runs app shortcuts even when the editor already handled the key. `Ctrl/Cmd+B` therefore makes text bold and toggles the sidebar at once.
- `app/commander.tsx` defines most actions inline, inside one long `useMemo`.
- `app/pages/settings/settings-shortcuts.page.tsx` and `app/tutorial/command-reference.ts` list shortcuts by hand.

## Do

1. Add `app/keyboard/commands.ts` *(new)* with the command type: `id`, `title`, `group`, `keywords`, `keys` (default shortcuts and sequences), `when(context)` and `run(context)`.
   - Ids are stable and readable, such as `notes.find`, `tabs.close`, `note.print`. Users will refer to them in settings.
   - `context` gives the current route, note, tabs, platform, `navigate` and the dispatchers, read when the command runs.
2. Move every action from `commander.tsx`, `shortcut-items.tsx` and the hotkeys in `root-layout.tsx` into the list, split into files by group.
3. Register keys from the list in one place, on top of `lib/hotkeys.ts`. Delete `lib/shortcuts.ts`.
   A command whose key the focused editor already handled must not run too. Check `event.defaultPrevented`, with an opt-out for keys the app must always get.
4. Make the palette, the Shortcuts settings page and the app section of the command reference read from the list.
5. Add commands for actions that only have a button today: note history, favorite, Markdown mode, Vim mode, frontmatter, splits, note info, and every page in the activity bar.
6. Put the sequences from [V2.md](../../V2.md#sequences-after-ctrlcmd) in the command data now. K02 makes them work.

## Don't

- Don't change the palette's look. K04 replaces it.
- Don't move editor formatting shortcuts such as bold. They stay with the editor until E06.
- Don't change the desktop-wide shortcuts (quick note, math note, floating editor). Electron registers those.

## Done when

- Adding an action means adding one entry to the list.
- Every shortcut that worked before still works, including `Ctrl/Cmd+1` to `9` and those with different keys in the browser.
- `Ctrl/Cmd+B` in a formatted note only makes text bold.
- Two commands with the same key in the same context fail a unit test.
- AI commands don't appear where `supportsAI()` is false, and desktop-only ones don't appear in the browser.

## Tests

- Unit: ids are unique, no key conflicts, `when` per platform. Update `app/commander.test.tsx`, `app/elements/shortcut-items.test.tsx` and `app/pages/settings/settings-shortcuts.page.test.tsx`.
- Browser: `tests/e2e/navigation.spec.ts`, `tests/e2e/recently-closed-tab.spec.ts` and `tests/e2e/text-commands.spec.ts` pass unchanged.
