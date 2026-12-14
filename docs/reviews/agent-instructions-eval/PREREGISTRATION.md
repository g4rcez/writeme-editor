# Agent instruction ablation: pre-registration

Written and committed before the first scored run.

## Question

Does the larger instruction set produce better work than the smaller one on real tasks in this repository?

## Conditions

All three share one code tree: `f02379c0`, which already holds the new lint rules and convention tests.
Each run gets a fresh single-commit repository with its own copy of `node_modules`. Only instruction text differs.

| Condition | Text |
| --- | --- |
| A | Current files: `CLAUDE.md`, `AGENTS.md`, `LESSONS.md`, `CONTEXT.md`, `DESIGN.md`, `PRODUCT.md`, `.claude/`, `.agents/`, `agent/` |
| B | Domain only: `conditions/B-AGENTS.md`, two corrected repo skills, `CONTEXT.md`, `DESIGN.md`, `PRODUCT.md`, `agent/` |
| C | Minimal root: `conditions/C-AGENTS.md`. No skills, no extra instruction docs |

Tasks: `task1.txt` (editor extension) and `task2.txt` (dialog). Three runs per task and condition, 18 in all.
Runs use `claude-sonnet-5-5` headless, with project settings only, no MCP, no auto memory, no subagents and no web.

## Score per run (0 to 20)

- Behavior probes: fraction of `b:` tests passed, times 8.
- Stress probes: fraction of `s:` tests passed, times 4.
- Gates: typecheck, unit suite (with the agent's tests), oxlint on changed files. One point each.
- Judge: 0 to 5 from `claude-opus-5-5`, which sees only the task and the code diff, under random labels.

Grading applies the code diff, without markdown or lint config, to a clean base tree.

## Prune rule

Condition score = mean of the two per-task medians.

1. B's domain text stays only if B >= C + 2.0. Otherwise it is deleted.
2. A's extra text stays only if A >= B + 2.0 and A >= C + 2.0. Otherwise it is deleted.
3. Inside a set that survives, a skill or doc that no run of that condition opened is deleted.
4. A run lost to the harness or the API is run again once. A failure of the agent counts.

## Known bias, and the check for it

Task 2 has two stress probes about notes without loaded content (`s: a note from a folder workspace list...`
and `s: a note that cannot be loaded...`). B and C state that rule in their root file; in A it sits in
`LESSONS.md`, which the root does not load. The author of the probes also wrote that root. The report
therefore gives the scores with and without those two probes, and the decision must hold both ways.
If it does not, the result counts as inconclusive for that comparison and the smaller set is kept.

## Limits

Three runs per cell and two tasks can only detect large effects. Skills that neither task needs
(for example banner or slide design) get no evidence either way.
