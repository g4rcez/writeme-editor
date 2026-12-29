# K09: Start screen and first run

**Track:** keyboard layout. **Depends on:** [K07](K07-layout-swap.md). **Size:** S

## Goal

With no note open, show a calm screen you can act on with one key. Help existing users find their way after the layout changed.

## Today

- `app/pages/dashboard.page.tsx` is the home page. On startup, the last open tab is restored instead, if there is one.
- `README.md`, `docs/` and the tutorial describe the old layout.

## Do

1. Show recent notes, numbered, and a short list of actions with single keys: `n` new note, `f` find, `g` search text, `t` today, `s` settings, `1` to `9` to open a recent note. Single keys work only while nothing else has focus.
2. Show the same screen in place of the editor after the last tab closes.
3. Once per user, show an introduction with the five keys that matter most: notes, text search, commands, explorer and `Ctrl/Cmd+;`. It must be possible to dismiss it and to open it again from the commands.
4. Update `README.md`, screenshots, `docs/search-views.md`, `docs/product/note-type-guide.md` and `app/tutorial/`.

## Don't

- Don't show the introduction on phones or in the floating windows.

## Done when

- From startup, a new user can create, find and close a note with only the keys shown on screen.
- Every button and key on the screen also works with a mouse or touch.

## Tests

- Browser: extend `tests/e2e/dashboard.spec.ts`. `goHome` in `tests/e2e/fixtures.ts` waits for a heading on this page; keep or update it.
