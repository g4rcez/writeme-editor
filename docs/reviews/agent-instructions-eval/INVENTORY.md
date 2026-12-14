# Inventory and claim classification

## Claims in the instruction files

Verdicts: **wrong** (the code or library says otherwise), **restates** (readable from code, types or config),
**enforced** (now a lint, test or compiler error), **keep** (judgment no check covers, a candidate for the root).

### CLAUDE.md (7,453 bytes, the only root file Claude Code loads)

| Claim | Verdict |
| --- | --- |
| Project overview, feature list, command list | restates (`package.json`) |
| Use `npm` | keep |
| `@/*` maps to `src/*`; every `src/...` path | wrong (`packages/editor/src`) |
| Never use `../../` | enforced (lint). It had 86 violations |
| Process separation, storage adapter, repository list, routing, IPC layout | restates; the repository list and route list are partial |
| AI IPC handlers live in `main.ts` | wrong in part (`ipc/ai-*.ipc.ts` exist) |
| State uses `createGlobalReducer` | wrong (no such call in the store) |
| Tailwind CSS 3 | wrong (4.3.3) |
| Outfit is the heading font | wrong (not referenced anywhere) |
| Extension registration, custom node views, parser layout, "how to add" recipes | restates |
| Suggestion `items()` must never reject | keep |
| `renderList` reads `node.attrs.tight`; atom nodes override `renderText()` | restates library behavior |
| Dexie cannot drop tables; versions only increase | enforced (test). "Cannot" is policy, not a Dexie limit |
| No `process.env` in renderer; `getHome()` is async | restates (types); sandbox is config in `main.ts` |
| Guard `window.electronAPI` with `isElectron()` | keep |
| `lucide-react` never imported | enforced (lint) |
| Search `@g4rcez/components` first | keep |
| `storageDirectory` is not a note id | keep |

### AGENTS.md (3,788 bytes, never loaded by Claude Code here)

| Claim | Verdict |
| --- | --- |
| Command list | restates |
| Playwright, not interactive browser | keep |
| PR screenshot and video, no direct push, green checks, no bypass | keep (branch protection could enforce the last three) |
| Add tests to existing suites | keep |
| `noImplicitAny` | enforced (compiler) |
| `type` over `interface`; explicit return types | wrong as a description (42 interfaces; inferred returns common); no check |
| Repositories in `repositories/dexie/` | wrong (`browser/`) |
| Named handlers, no logic in JSX | keep |
| No raw palette colors | enforced (test) |
| Comments only when needed | keep |

### LESSONS.md (9,108 bytes, never loaded by Claude Code here)

| Entry | Verdict |
| --- | --- |
| Hook order (temporal dead zone) | enforced already (`tsc` rejects the dependency-array case in the example) |
| Raw colors | enforced (test) |
| Token value table and "three traps" | wrong (the theme was replaced; values no longer match `dark.ts`) |
| Stub notes have no content | keep |
| Browser tests import `test` from `./fixtures` | enforced (lint) |
| No Suspense above a mounted editor | keep |
| Android and iOS autofocus | restates (the comment at `editor.tsx` `onMount` says the same) |

### Repo skills

| Skill | Finding |
| --- | --- |
| `tiptap-editor-scroll` | wrong: `setTextSelection` does not call `scrollIntoView` (see Tiptap's source) |
| `tiptap-image-paste` | wrong: ProseMirror asks `editorProps` before plugins, not after |
| `tiptap-keyboard-shortcuts` | wrong: `addKeyboardShortcuts` is a keymap `handleKeyDown`, and a handled key gets `preventDefault` |
| `typography-colors` | mostly right; `title` resolves to `primary`, not `emphasis` |
| `date-formatting` | restates `lib/dates`; now enforced (test) |
| `phosphor-icons` | never loaded (not under `.claude/skills/`); wrong: no global duotone `IconContext` exists |
| `g4rcez-components` (389,905 bytes) | stale copy of what the package ships in `node_modules/@g4rcez/components/ai/` |

### Vendored skills

`react-developer`, `github-cli`, `emil-design-eng`, `transitions-dev`, `ui-ux-pro-max`, `wcag-audit-patterns`,
and, only under `.agents/`, `banner-design`, `brand`, `design`, `design-system`, `slides`, `ui-styling`,
`improve`. These are generic or unrelated to this app. They are classified per skill, not per line.
`.agents/skills/` also duplicates the repo skills, and `web-design-guidelines` is a broken symlink.


Skills are totaled per folder (all files). Every other file is listed alone.

## Instruction and skill folders

| Folder | Files | Bytes |
| --- | ---: | ---: |
| `.agents/skills/banner-design` | 2 | 13,319 |
| `.agents/skills/brand` | 18 | 88,892 |
| `.agents/skills/date-formatting` | 1 | 2,128 |
| `.agents/skills/design` | 35 | 241,945 |
| `.agents/skills/design-system` | 27 | 179,369 |
| `.agents/skills/emil-design-eng` | 1 | 28,447 |
| `.agents/skills/github-cli` | 1 | 4,406 |
| `.agents/skills/improve` | 4 | 45,185 |
| `.agents/skills/react-developer` | 1 | 16,656 |
| `.agents/skills/slides` | 6 | 19,304 |
| `.agents/skills/tiptap-editor-scroll` | 1 | 5,110 |
| `.agents/skills/tiptap-image-paste` | 1 | 6,028 |
| `.agents/skills/tiptap-keyboard-shortcuts` | 1 | 3,085 |
| `.agents/skills/transitions-dev` | 20 | 107,832 |
| `.agents/skills/typography-colors` | 1 | 3,610 |
| `.agents/skills/ui-styling` | 16 | 170,925 |
| `.agents/skills/ui-ux-pro-max` | 71 | 3,698,327 |
| `.agents/skills/wcag-audit-patterns` | 2 | 12,717 |
| `.claude/skills/date-formatting` | 1 | 2,128 |
| `.claude/skills/g4rcez-components` | 50 | 389,905 |
| `.claude/skills/github-cli` | 1 | 4,407 |
| `.claude/skills/react-developer` | 1 | 16,656 |
| `.claude/skills/tiptap-editor-scroll` | 1 | 5,111 |
| `.claude/skills/tiptap-image-paste` | 1 | 6,028 |
| `.claude/skills/tiptap-keyboard-shortcuts` | 1 | 3,085 |
| `.claude/skills/typography-colors` | 1 | 3,610 |
| **Total** | 266 | 5,078,215 |

## Files

| File | Bytes |
| --- | ---: |
| `.claude/phosphor-icons/SKILL.md` | 9,351 |
| `.claude/settings.local.json` | 69 |
| `.claude/skills/emil-design-eng` (symlink) | 36 |
| `.claude/skills/transitions-dev` (symlink) | 36 |
| `.claude/skills/ui-ux-pro-max` (symlink) | 34 |
| `.claude/skills/wcag-audit-patterns` (symlink) | 40 |
| `.claude/skills/web-design-guidelines` (symlink) | 42 |
| `.github/skills/ui-ux-pro-max` (symlink) | 34 |
| `AGENTS.md` | 3,788 |
| `CHANGELOG.md` | 48,933 |
| `CHANGELOG/2026.05.27.f9692e1.md` | 2,145 |
| `CLAUDE.md` | 7,453 |
| `CONTEXT.md` | 370 |
| `DESIGN.md` | 19,928 |
| `LESSONS.md` | 9,108 |
| `PRODUCT.md` | 2,802 |
| `PUBLISH.md` | 8,153 |
| `README.md` | 8,371 |
| `agent/knowledge-vault/index.md` | 428 |
| `agent/knowledge-vault/notes/202607110503-safe-local-database-migrations.md` | 2,091 |
| `agent/knowledge-vault/notes/202607111108-tailwind-v4-with-v3-token-preset.md` | 1,571 |
| `agent/knowledge-vault/notes/202607241414-provider-scoped-async-settings-state.md` | 2,271 |
| `agent/knowledge-vault/notes/202607241502-codex-model-discovery-contract.md` | 1,942 |
| `docs/build-profiles.md` | 12,073 |
| `docs/editor-block-actions.md` | 2,325 |
| `docs/editor-footnotes.md` | 2,575 |
| `docs/editor/neovim.md` | 9,053 |
| `docs/editor/vim-store-policy.md` | 3,557 |
| `docs/product/note-starter-examples.md` | 5,405 |
| `docs/product/note-type-guide.md` | 5,588 |
| `docs/product/task-filter-recovery.md` | 4,208 |
| `docs/reviews/pr-27/README.md` | 4,939 |
| `docs/search-views.md` | 3,099 |
| `docs/specs/001-excalidraw-note-and-full-page-json-view.md` | 5,965 |
| `docs/specs/002-meeting-note.md` | 12,699 |
| `docs/testing/handwriting-device-checks.md` | 7,482 |
| `docs/testing/handwriting-playwright.md` | 9,514 |
| `docs/testing/handwriting-production-readiness.md` | 10,560 |
| `docs/testing/memory-report.md` | 13,556 |
| `docs/testing/note-comments-production.md` | 6,570 |
| `docs/testing/platform-playwright.md` | 20,004 |
| `hooks.json` | 196 |
| `packages/README.md` | 4,899 |
| `packages/android/README.md` | 1,523 |
| `packages/cli/README.md` | 4,741 |
| `packages/ios/README.md` | 2,692 |
| `packages/ios/native/App/CapApp-SPM/README.md` | 162 |
| `packages/landing/.impeccable/surfaces/app-page-tsx.md` | 2,720 |
| `packages/landing/AGENTS.md` | 329 |
| `packages/landing/DESIGN.md` | 8,310 |
| `packages/landing/PRODUCT.md` | 1,896 |
| `packages/landing/README.md` | 393 |
| `packages/math/README.md` | 2,093 |
| `packages/mcp/CONTRACT.md` | 13,351 |
| `packages/mcp/README.md` | 15,366 |
| `packages/mobile/README.md` | 5,847 |
| `plans/015-resolve-legacy-credential-migration.md` | 11,494 |
| `plans/016-improve-writing-finding-linking.md` | 33,540 |
| `plans/README.md` | 3,912 |
| `plans/css-class-migration-audit.md` | 44,695 |
| `plans/dependency-bundle-audit.md` | 13,053 |
