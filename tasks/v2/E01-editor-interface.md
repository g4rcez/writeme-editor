# E01: Editor interface and baselines

**Track:** editor. **Depends on:** nothing. **Size:** L

## Goal

The rest of the app talks to "the editor", not to Tiptap. And we know how fast today's editor is, so later tasks can prove they're better.

## Today

- `app/editor-global-ref.tsx` exposes the active editor in three references. One is a Tiptap `Editor`, which is `null` in Markdown mode. The other two, for search and actions, already work for both editors.
- These use the Tiptap reference: `app/components/note-footer.tsx`, `app/components/phone-keyboard-toolbar.tsx`, `app/components/tasks-dialog.tsx`, `app/frontmatter.ts`, `app/root-layout.tsx`, `app/commander.tsx`, `app/ai/ai-drawer.tsx`, `app/elements/code-block.tsx`, `app/extensions/asset-cleanup.tsx`.
- `app/editor.tsx` (over 1,200 lines) mixes loading, saving, conflict handling, file changes on disk and Tiptap setup.

## Do

1. Define one `NoteEditor` interface: get and replace the Markdown, get and set the selection, insert text at the caret, focus, jump to a line or heading, search, run a named action, subscribe to changes, and report whether it's read-only.
2. Implement it for Tiptap and for the raw Markdown editor. Move the files above to it. Files under `app/elements/` and `app/extensions/` that only exist for Tiptap may keep the Tiptap editor.
3. Take loading, autosave, save conflicts and disk changes out of `editor.tsx` into hooks that don't depend on the editor, with their current behavior and tests.
4. Add a corpus of Markdown notes as test data: every block Writeme writes, Obsidian syntax, odd spacing, CRLF, tabs, no final newline, mixed languages, and notes of about 10 KB, 200 KB and 2 MB.
5. Measure both current editors on the corpus: time to open, delay from key press to paint (median and 95th percentile), and memory. Commit the script to `scripts/` and the numbers to `docs/editor/` *(new file)*, with the machine they were measured on.
6. Record which corpus notes today's `formatted` mode changes when an unedited note is saved. This shows what `live` improves.

## Don't

- Don't change anything the user can see.

## Done when

- Outside the Tiptap-only folders, no file imports `editorGlobalRef` as a Tiptap editor.
- The measuring script gives similar numbers on repeated runs.

## Tests

- Unit: one shared set of `NoteEditor` tests that runs against both editors, and later against `live`.
- Browser: `tests/e2e/note-save.spec.ts`, `tests/e2e/data-safety.spec.ts` and `tests/e2e/note-recovery.spec.ts` pass unchanged.
