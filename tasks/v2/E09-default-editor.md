# E09: Make live the default

**Track:** editor. **Depends on:** [E03](E03-text-blocks.md), [E04](E04-widgets.md), [E05](E05-tables.md), [E06](E06-block-actions.md), [E07](E07-typing-help.md), [E08](E08-connected-features.md). **Size:** M

## Goal

Everyone writes in the new editor, with a way back for one release.

## Before starting

- Every row of the [parity table](../../V2.md#editor-parity) is done on desktop, web, iOS and Android.
- The maintainer has used `live` as their only editor for at least two weeks, on real notes.

## Do

1. Make `live` the default in `store/settings.schema.ts`. Move users on `formatted` to it once, and tell them where to switch back. Users on `markdown` stay there.
2. Keep `formatted` in Settings as "Previous editor" for one release.
3. Switch the note page, splits, quick notes, math notes, the floating editor and the template editor.
4. Run the corpus test and the E01 measurements on the release build of each platform, and publish the numbers.
5. Update `README.md`, `docs/editor/`, `docs/editor-block-actions.md` and the tutorial.

## Don't

- Don't rewrite any existing note during the move.

## Done when

- The full browser, production, native and mobile suites pass with `live` as the default.
- Switching back to the previous editor and forward again loses nothing.

## Tests

- Unit: the settings move, including users who come from the older `rich` and `raw` values.
- Browser: tests that look for `.ProseMirror` move to the shared `NoteEditor` helpers.
