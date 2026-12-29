# E08: Connected features

**Track:** editor. **Depends on:** [E03](E03-text-blocks.md), [E04](E04-widgets.md). **Size:** L. Can ship as several pull requests.

## Goal

Features around the editor work the same in `live` mode.

## Do

| Feature | Current code | Notes |
|---|---|---|
| Comments | `app/comments/`, `lib/note-comments.ts` | Highlights follow the text as it's edited |
| Writing assistant | `app/writing-assistant/markdown-adapter.ts` | Already works with CodeMirror. Check it over hidden characters and widgets. |
| AI prompt on a selection | `app/ai/ai-drawer.tsx`, `app/components/formatting-toolbar.tsx` | Only where `supportsAI()` is true |
| Find and replace | `app/components/find-replace-bar.tsx` | A match in hidden text, such as a link address, is shown |
| Jump to heading or block | `lib/scroll-to-subpath.ts` | Today it searches the page for elements. Use positions in the text, so it also works for parts not on screen. |
| Scroll position | `app/hooks/use-editor-scroll-memory.ts` | |
| Link repair | `lib/note-link-repair.ts` | |
| History | `app/components/note-history-dialog.tsx` | Restoring replaces the text in one undo step |
| Print and PDF export | `lib/print-document.ts` | CodeMirror only draws what's on screen. Print from a rendered copy of the whole note. |
| Phone toolbar | `app/components/phone-keyboard-toolbar.tsx` | Uses the commands from E06 |
| Spelling menu | `main-process/spelling-context-menu.ts` | |
| Deleting unused attachments | `app/extensions/asset-cleanup.tsx` | Undo must not leave a missing file |
| Research excerpts | `app/components/send-research-excerpt.tsx` | |

## Don't

- Don't write comment markers into notes if they aren't stored there today.

## Done when

- Each row works in `live` mode on desktop and web, and on phones where the feature exists there.
- Printing a long note with diagrams, math and tables gives the whole note, like `formatted` mode does.

## Tests

- Browser, in `live` mode: `tests/e2e/note-comments.spec.ts`, `tests/e2e/writing-assistant.spec.ts`, `tests/e2e/note-recovery.spec.ts`, `tests/e2e/research-excerpts.spec.ts`.
- Mobile: `--platform ios --suite mobile` and `--platform android --suite mobile`.
- Native: `tests/native/note-comments.spec.ts`.
