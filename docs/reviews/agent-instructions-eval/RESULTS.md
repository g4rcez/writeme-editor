# Agent instruction ablation: results

Protocol: [PREREGISTRATION.md](PREREGISTRATION.md), committed before the first scored run.
Claims: [INVENTORY.md](INVENTORY.md). Per-run data: [runs.json](runs.json).

## Scorecard

Score per run is 0 to 20. Each cell lists the three runs; the condition score is the mean of the two medians.

| Condition | Task 1 (editor extension) | Task 2 (dialog) | Score |
| --- | --- | --- | ---: |
| A: current text | 19, 18, 19 | 18, 18, 19 | 18.50 |
| B: domain only | 18, 19, 19 | 18, 19, 17.33 | 18.50 |
| C: minimal root | 19, 19, 19 | 18, 18, 18 | 18.50 |

Without the two stub-note probes the scores are also equal (18.50 each), so the known bias did not decide anything.

**Decision.** B − C = 0 and A − B = 0, both under the 2.0 threshold. Both larger sets are deleted and C stays.

## What the tie does and does not show

The tasks were too easy to separate the conditions. All 18 runs passed every gate, and 17 passed every probe,
so only the judge's score (3 or 4) varied much, and a 2-point gap was close to unreachable. The result is
"no measurable benefit on these two tasks", not "the text is useless".

Two tasks and three runs per cell, one coding model (`claude-sonnet-5-5`), one judge call per task
(`claude-opus-5-5`). Neither task was a visual redesign or a slide or brand job, so `DESIGN.md`, `PRODUCT.md`
and the design skills are deleted by the rule without direct evidence.

## What was opened

| Text | A (6 runs) |
| --- | --- |
| `CLAUDE.md` | loaded at start in all 6 |
| Skills `tiptap-editor-scroll`, `tiptap-keyboard-shortcuts` | 3 (all task 1) |
| Skill `date-formatting` | 3 (all task 2) |
| `AGENTS.md`, `LESSONS.md` | 2, found by exploring; **neither is loaded at start** |
| Skills `g4rcez-components`, `react-developer`, `typography-colors`, `tiptap-image-paste`, `github-cli`, `emil-design-eng`, `transitions-dev`, `ui-ux-pro-max`, `wcag-audit-patterns` | never |
| `DESIGN.md`, `PRODUCT.md`, `CONTEXT.md`, `agent/knowledge-vault/` | never |

In B, `editor-scroll` was invoked in all 3 task 1 runs and `CONTEXT.md` read in 2 task 2 runs.
`typography-colors`, `DESIGN.md`, `PRODUCT.md` and the knowledge vault were never opened.

## Where extra text hurt or helped

These counts were made after seeing the diffs. They are not part of the score.

| Behavior | A | B | C |
| --- | --- | --- | --- |
| Added a Playwright test | 0/6 | 6/6 | 6/6 |
| Task 1: added manual scroll code instead of `scrollIntoView()` | 3/3 | 3/3 | 0/3 |
| Task 1: copied the scroll helper instead of importing it | 1/3 | 1/3 | 0/3 |
| Task 2: wrote its own stub fetch instead of `useNoteContents` | 1/3 | 1/3 | 3/3 |

- **Helped:** the Playwright rule. It was in `AGENTS.md`, which the old setup never loaded.
- **Hurt:** the scroll skill. Its runs hand-rolled what the library already does; C passed the same scroll probe.
- **Hurt:** the minimal root's own stub line, which named `getOne` first. The text is left as tested;
  the new convention test catches the mistake in components.

## Recurring failures turned into checks

| Failure | Check |
| --- | --- |
| Scroll math copied (also already duplicated in `footnotes.tsx`) | `lib/editor-scroll.ts` plus a convention test |
| Component fetches stub content itself | convention test |
| New editor shortcut missing from the command reference (2 of 9 runs) | convention test |

Each of the three tests was run against a recorded diff with that failure and failed as intended.

## Deviations

- The scorer divided task 2's stress probes by 7 when there are 6. Fixed after the runs. It moved every
  task 2 score in all conditions by the same formula and changed no difference.
- Run directories are under `/tmp`, because Claude Code does not load `CLAUDE.md` for projects inside its own
  temporary directory. This was found by a load check before the pre-registration.

## Not tested

Instruction files under `packages/landing/`, user-level files under `~/.claude`, and `docs/` (identical in all
conditions). The Playwright tests that agents wrote were not run by the grader.

## Restoring something

Every deleted file is on `main`, for example `git checkout main -- DESIGN.md PRODUCT.md`.
