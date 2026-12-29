# E07: Typing help

**Track:** editor. **Depends on:** [E02](E02-live-core.md). **Size:** M

## Goal

Completion, links to notes, emoji, text commands and smart paste work in `live` mode.

## Today

- `app/extensions/markdown-completion.ts` already completes words, headings and tags in CodeMirror, with shared data in `app/extensions/editor-completion-data.ts` and the menu in `app/extensions/editor-completion-menu.ts`.
- Only Tiptap has note mentions (`app/elements/mention.tsx`, `app/extensions/mention-search.ts`), emoji (`app/extensions/emoji-picker.tsx`), text commands such as dates and math (`app/commands/commands.ts`), pasting a URL over text (`app/extensions/link-paste.ts`), and copying as rich text (in `app/editor.tsx`).
- `lib/markdown-paste/` cleans up pasted Markdown.

## Do

1. Bring note mentions (`@` and `[[`), headings and blocks within a note (`[[Note#`), files, hashtags and emoji into the existing CodeMirror menu. One menu, one set of keys.
2. Port the text commands. A replacement is one undo step, so a single undo brings back what was typed.
3. Continue lists, tasks and quotes on Enter, and end them on an empty item.
4. Paste: HTML becomes Markdown, a URL over selected text becomes a link, images and files are saved as attachments like today, and "paste as plain text" stays plain.
5. Copy puts Markdown and rich text on the clipboard.
6. Leave code blocks, inline code, math and frontmatter alone: no completion of mentions, no text commands, no smart punctuation.

## Don't

- Don't let a suggestion source throw or reject. Return an empty list.
- Don't send typed text anywhere. Completion stays local.

## Done when

- The menu opens within 50 ms in a workspace of 5,000 notes.
- Composing Japanese or Chinese text never opens or confirms a menu by accident.
- Pasting from Google Docs, Notion, a web page and a spreadsheet gives clean Markdown.

## Tests

- Unit: `app/commands/commands.test.ts`, `app/extensions/mention-search.test.ts` and `lib/markdown-paste/normalize-markdown.test.ts` still pass. Add HTML samples from the sources above.
- Browser: `tests/e2e/editor-completion.spec.ts` and `tests/e2e/text-commands.spec.ts` in `live` mode.
