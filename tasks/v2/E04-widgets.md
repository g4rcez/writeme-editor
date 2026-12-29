# E04: Widgets

**Track:** editor. **Depends on:** [E02](E02-live-core.md). **Size:** XL. Ship one pull request per group.

## Goal

Blocks that show something other than their text, such as code, diagrams, math, media and embeds, work in `live` mode.

## Today

Most views are React components made for Tiptap:

- Code: `app/elements/code-block.tsx` and `app/elements/code-block/` (code editor, title, formatting, run output, Mermaid, Graphviz, flowchart, LaTeX, math, Excalidraw, freehand).
- Media: `app/extensions/image-extension.tsx`, `app/extensions/video-extension.tsx`, `app/extensions/pdf-extension.tsx`, `app/elements/youtube-block.tsx`.
- Links: `app/elements/link-preview.tsx`, `app/elements/mention.tsx`, `app/elements/note-embed.tsx`.

## Do

1. Build one bridge that shows a React component as a CodeMirror block or inline widget. It must:
   - keep the component mounted while other text changes,
   - tell CodeMirror when its height changes, so scrolling doesn't jump,
   - load heavy views only when they scroll into view,
   - give the component a way to change exactly its own text range.
2. Separate each view from Tiptap (`NodeViewWrapper` and similar), so both editors can use it until E10.
3. Port in this order, each as its own pull request:
   1. **Code blocks.** Edit the code directly in the main editor with language highlighting, not in a nested editor. Title, language, copy, format and run stay in a small header.
   2. **Diagrams and LaTeX.** The picture shows; moving the caret in shows the source beside or above it.
   3. **Math**, inline and block.
   4. **Images, video, PDF, YouTube.** Resizing writes the same Markdown or HTML as today.
   5. **Note links, embeds and link previews.** Embeds keep the two-level limit and cycle check of `lib/note-preview.ts`.
   6. **Excalidraw and freehand blocks.**
4. Every widget can be selected, entered, left and deleted with the keyboard. Arrow keys never skip over it or get stuck in it.

## Don't

- Don't weaken the checks for running code (`ipc/execution.ipc.ts`) or for HTML shown in widgets.
- Don't start a React root for widgets that were never visible.

## Done when

- A note with 100 code blocks and 20 diagrams opens no slower than in `formatted` mode and scrolls without jumps.
- Editing text above a widget doesn't reload it. A playing video keeps playing.
- The corpus test passes.

## Tests

- Unit: text changes per widget, and the bridge cleaning up after itself.
- Browser: `tests/e2e/code-block-title.spec.ts`, `tests/e2e/note-embeds.spec.ts`, `tests/e2e/note-links.spec.ts` and `tests/e2e/canvas-note-cards.spec.ts` scenarios in `live` mode.
- Mobile: `tests/mobile/excalidraw.spec.ts` and `tests/mobile/pdf.spec.ts` still pass.
