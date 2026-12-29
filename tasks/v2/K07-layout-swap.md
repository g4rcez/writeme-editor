# K07: The layout swap

**Track:** keyboard layout. **Depends on:** [K02](K02-key-sequences.md), [K03](K03-key-hints.md), [K04](K04-picker-core.md), [K05](K05-text-search.md), [K06](K06-picker-sources.md). **Size:** XL

## Goal

Replace the desktop and web layout with tabs, a full-space editor, a status line and a sidebar (one Linear-style column: pages, folding sections and the file tree) that is open by default. There's no setting to go back, so nothing may be lost.

## Today

- `app/layouts/main.layout.tsx`: header with tabs and buttons, `app/layouts/sidebar.tsx`, main area, context pane.
- `app/pages/note.page.tsx`: the note toolbar, the Vim and Markdown switches, and the linked notes under the note.
- `app/components/note-footer.tsx`: the status bar.
- `app/components/sidebar/explorer-pane.tsx` and `app/components/tree-view/`: the file tree, with arrow keys, Enter and Delete.
- iPads and tablets use this layout too. `usePhoneShell()` in `app/hooks/use-is-compact.ts` decides who gets the phone layout.

## Do

1. **Layout.** Tab bar, editor area, status line. Keep `#main-scroll-container`, which scroll code and tests rely on.
2. **Status line.** Build it from `note-footer.tsx`: path, save status, keys typed so far, word count, plus buttons for notes, commands and explorer. Buttons are at least 44 px on touch screens. When Vim mode is on, keep the mode indicator that the footer shows today.
3. **Sidebar.** One column on the left: the workspace with search and new note, the pages (home, today, open tasks, all notes), folding sections (views, groups, AI chat; recent notes; the file tree) and settings at the foot. Open on a first run, toggled with `Ctrl/Cmd+B`, remembered between sessions. Opening it by hand moves focus into it and to the current file; being open at startup leaves the focus in the editor. Arrows, Enter, `F2` to rename, Delete, create file and folder, move, and typing to filter. Escape returns to the editor, and closes it only where it covers the editor (below 768 px).
4. **`Ctrl/Cmd+B` is also bold.** Today, pressing it in a formatted note does both: it makes the text bold and toggles the sidebar (confirmed on v2.24.0). In an editor with bold, it must only make text bold. Everywhere else it toggles the explorer. `Ctrl/Cmd+;` `e` toggles the explorer from anywhere.
5. **Settings.** Give the settings pages their own navigation, from `app/settings/settings-sections.ts`. Today it lives in the sidebar, and `app/root-layout.tsx` opens the sidebar on those pages.
6. **Note page.** Remove the shared toolbar buttons and the linked notes list. Keep the toolbars of drawings, PDFs, task boards, meetings and JSON notes.
7. **Remove:** activity bar, sidebar shell and panes, context pane, focus mode, unused state in `app/contexts/layout-context.tsx` and `store/ui.store.ts`, and the matching CSS in `app/styles/`. Run `npx knip` for leftovers.
8. Walk through the [V2.md table](../../V2.md#where-each-removed-control-goes) and test every row.

## Don't

- Don't put a `<Suspense>` boundary above the editor. `root-layout.tsx` explains the crash it causes.
- Don't change the phone layout, the quick note, math note or floating editor windows.
- Don't add new features here. If something is missing, finish it in the task it belongs to.

## Done when

- Every row of the table works with the keyboard alone and Vim mode off.
- Mouse users can open a note, create one, run a command and open Settings without knowing a shortcut. The same works on an iPad without a keyboard.
- Opening and closing the explorer keeps the caret and scroll position.
- The layout works at 200% zoom and in a 768 px wide window.

## Tests

- About 29 test files and helpers mention the old layout. Update shared helpers first: `createNote` in `tests/e2e/fixtures.ts`, `tests/helpers/handwriting.ts`, `tests/helpers/memory-harness.ts`.
- Replace `tests/e2e/activity-bar.spec.ts` and `tests/native/context-pane.spec.ts` with tests for the new controls. Don't just delete them.
- Suites: `--suite browser`, `--suite native`, and `--platform ios --suite mobile`.
- `tests/native/search-views.spec.ts` and `tests/e2e/escape-layers.spec.ts` have failed on an unchanged `main` before. Run them there first, to tell old failures from new ones.
