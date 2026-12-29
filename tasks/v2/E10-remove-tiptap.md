# E10: Remove Tiptap

**Track:** editor. **Depends on:** [E09](E09-default-editor.md), after one release. **Size:** L

## Goal

One editor engine, less code and a smaller app.

## Today

104 non-test files import Tiptap. Most are the editor itself. These use it for something else:

- `lib/render-tiptap-to-html.ts` and `lib/note-preview.ts`: Markdown to HTML
- `lib/task-note.ts` and `app/components/task-note-view.tsx`: task boards
- `app/ai/markdown-chat-composer.tsx`: the chat input
- `lib/editor-storage.ts`, `lib/editor-utils.ts`, `lib/editor-scroll.ts`
- `app/pages/about.page.tsx`: the list of libraries

## Do

1. Replace those uses first, each in its own pull request. Markdown to HTML needs one renderer with one set of safety rules for HTML.
2. Remove the `formatted` mode. Move anyone still on it to `live`.
3. Delete `app/extensions.tsx`, `app/extensions/tiptap-markdown/`, `app/extensions/neovim/`, `lib/markdown-worker/` and the Tiptap-only parts of `app/elements/` and `app/extensions/`. The hand-written Vim layer goes too: Vim mode uses the CodeMirror extension.
4. Remove the `@tiptap/*` and `prosemirror-*` packages, then run `npx knip`.
5. Update `AGENTS.md`, which has rules specific to Tiptap, and `docs/editor/neovim.md`.

## Don't

- Don't delete a test because it names Tiptap. Move what it checks.

## Done when

- No `@tiptap` or `prosemirror` import or package is left.
- App size, startup time and memory are reported before and after.
- Task boards, chat and note previews look and work as before.

## Tests

- All suites on all platforms, including `tests/native/memory-footprint.spec.ts`.
