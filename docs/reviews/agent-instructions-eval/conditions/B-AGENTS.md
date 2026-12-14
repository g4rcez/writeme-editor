# Writeme

Electron and PWA note app built on React and Tiptap. The app source is `packages/editor/src` (alias `@/`). Use `npm`; releases alone use `pnpm release <patch|minor|major>`.

Checks: `npm run typecheck`, `npm test`, `npm exec oxlint -- packages/editor/src`. Browser tests: `npm run test:e2e -- --platform <windows|ios|osx|linux|android> --suite <browser|production|native|landing|profiles|mobile|device>` (see `docs/testing/platform-playwright.md`).

## Rules that no check covers

- A note from `state.notes` can be a stub with empty content (folder workspaces). Before reading or writing its content, load it with `repositories.notes.getOne(id)` or `useNoteContents` from `@/lib/note-contents`.
- `storageDirectory` is a filesystem path, never a note id.
- Guard `window.electronAPI` calls with `isElectron()` in code that also runs in the PWA.
- A Tiptap suggestion `items()` must not throw or reject, or the popup dies silently. Return `[]`.
- Keep JSX declarative: name handlers and nontrivial conditions instead of inlining them.
- Look in `@g4rcez/components` before building a UI control.
- Do not add a `<Suspense>` boundary above a mounted editor. Run `--platform ios --suite mobile` after changing what loads lazily.
- Comment only what the code cannot say.
- Verify features with Playwright tests, not by driving a browser by hand. Add tests to the existing suites, without new workflow steps or filename allowlists.

## Delivery

- Deliver by pull request, never by pushing to `main`. Include a screenshot and a short video of the change.
- Merge only when every required check passed on the latest commit and the branch is up to date. Never bypass a check.

## Domain references

- `CONTEXT.md`: domain vocabulary.
- `PRODUCT.md`: who the product is for. `DESIGN.md`: the UI brief, for visual work.
- `agent/knowledge-vault/index.md`: notes on migrations, theming and provider settings.
