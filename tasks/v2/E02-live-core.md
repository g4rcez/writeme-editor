# E02: Live core

**Track:** editor. **Depends on:** [E01](E01-editor-interface.md). **Size:** L

## Goal

A new editor mode, `live`: CodeMirror over the Markdown text, shown as rich text while you type. The text in the file is always the source of truth.

## Today

- `app/elements/raw-markdown-editor.tsx` is a working CodeMirror editor with saving, search, link repair, completion, the writing assistant and Vim.
- `formatted` mode turns Markdown into a Tiptap document and writes it back on save, so it can rewrite parts of a file the user never touched.
- The mode is `editorMode` in `store/settings.schema.ts`: `formatted` or `markdown`.

## Do

1. Add `live` to `editorMode`, marked as a preview in Settings and in the Markdown mode command.
2. Share the setup of `raw-markdown-editor.tsx` between `markdown` and `live`. `live` adds rendering only.
3. Render these in place with CodeMirror decorations, from the Markdown syntax tree: headings, bold, italic, underline, strikethrough, inline code, `==highlight==`, `~subscript~`, links, lists, quotes with their themes, and horizontal rules.
4. Show the Markdown characters of an element only while the caret or selection touches it. The text must not jump vertically when they appear.
5. Match the typography of `formatted` mode, using the theme variables in `app/styles/`.
6. Build decorations for the visible part only, so large notes stay fast.
7. Blocks that aren't supported yet show as plain Markdown text.
8. **Alignment and color:** `formatted` mode offers text alignment, but it's lost after saving and reloading (confirmed on v2.24.0). Check text color too. If today's format doesn't save them, remove the rows from the parity table instead of porting them.
9. Keep the existing Vim setting working through the extension that `raw-markdown-editor.tsx` already uses. Improving it is [V04](V04-vim-live-editor.md).

## Don't

- Don't convert notes to another format, not even internally.
- Don't port blocks or tables here.

## Checkpoint

After step 6, compare with the E01 numbers and try it on a real iPhone, iPad and Android phone. **Stop and discuss** if:

- typing delay on any corpus note is worse than in `formatted` mode, or
- Japanese, Chinese or accent input breaks at rendered text, or
- selecting text by touch is unreliable on iOS.

## Done when

- Opening, scrolling and saving every unedited corpus note keeps every byte.
- Undoing all edits gives back the original bytes.
- Screen readers read the text, and headings and links are announced.

## Tests

- Unit: decorations per element, and the byte-for-byte corpus test. Every later E task must keep that test passing.
- Browser: typing, caret movement over hidden characters, selection, copy, undo.
- Mobile: `--platform ios --suite mobile` and `--platform android --suite mobile`.
