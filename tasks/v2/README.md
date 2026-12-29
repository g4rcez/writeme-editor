# V2 tasks

The goals, layout, keys and parity table are in [V2.md](../../V2.md). Each file here is one pull request unless it says otherwise.

## Status

Update this table in the pull request that does the work: `todo`, `doing`, `done`.

| Task | Depends on | Status |
|---|---|---|
| [K01 Command registry](K01-command-registry.md) | none | done |
| [K02 Key sequences and key editor](K02-key-sequences.md) | K01 | done |
| [K03 Key hints](K03-key-hints.md) | K02 | done |
| [K04 Picker core and first sources](K04-picker-core.md) | K01 | done |
| [K05 Text search source](K05-text-search.md) | K04 | done |
| [K06 Remaining picker sources](K06-picker-sources.md) | K04 | done |
| [K07 The layout swap](K07-layout-swap.md) | K02, K03, K04, K05, K06 | done |
| [K08 Keyboard splits and focus](K08-splits-and-focus.md) | K07 | done |
| [K09 Start screen and first run](K09-start-screen.md) | K07 | done |
| [E01 Editor interface and baselines](E01-editor-interface.md) | none | todo |
| [E02 Live core](E02-live-core.md) | E01 | todo |
| [E03 Text blocks](E03-text-blocks.md) | E02 | todo |
| [E04 Widgets](E04-widgets.md) | E02 | todo |
| [E05 Tables](E05-tables.md) | E02 | todo |
| [E06 Block actions](E06-block-actions.md) | E03, K01 | todo |
| [E07 Typing help](E07-typing-help.md) | E02 | todo |
| [E08 Connected features](E08-connected-features.md) | E03, E04 | todo |
| [E09 Make live the default](E09-default-editor.md) | E03, E04, E05, E06, E07, E08 | todo |
| [E10 Remove Tiptap](E10-remove-tiptap.md) | E09 | todo |
| [V01 App commands from Vim](V01-vim-app-commands.md) | K02 | todo |
| [V02 Commands in init.ts](V02-vim-init-commands.md) | V01 | todo |
| [V03 Vim keys outside the editor](V03-vim-lists.md) | K07 | todo |
| [V04 Vim in the live editor](V04-vim-live-editor.md) | E02 | todo |

## Order

Track K comes first: K01, then K02 and K04, then K03, K05 and K06 in any order, then K07. E01 can start at any time. V tasks are optional and never block K or E.

## Rules for every task

- **Keep the tracks apart.** K and E tasks must work with Vim mode off and must not need Vim state or Vim keys. Vim work belongs in a V task.
- **Follow `AGENTS.md`.** The rules that matter most here:
  - A note from `state.notes` can be a stub with empty content. Load it with `repositories.notes.getOne(id)` or `useNoteContents` before reading its text.
  - Guard `window.electronAPI` with `isElectron()`.
  - Look in `@g4rcez/components` before building a control.
  - Don't add a `<Suspense>` boundary above a mounted editor.
- **Checks:** `npm run typecheck`, `npm test`, `npm exec oxlint -- packages/editor/src`, and the Playwright suites the task names. Add tests to existing suites, without new workflow steps or filename allowlists.
- **Deliver by pull request** with a screenshot and a short video.

## Paths

Paths in the task files start at `packages/editor/src/`, except those starting with `tests/`, `docs/`, `scripts/` or `packages/`. Files marked *(new)* don't exist yet, and their names are suggestions.
