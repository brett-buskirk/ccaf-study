# Practice exam maintenance tools

Command-line helpers for growing and correcting the question bank in `../ccaf-practice.html`. They were
built for the 150 → 500 expansion and are covered by `npm test` (`test/tools.cjs`). People taking the quiz
never need them.

Read `.claude/references/question-authoring.md` first. It covers allowed sources, quality rules, and the
writer-then-reviewer process these tools support. Run every command from `practice-exam/`. Each tool
accepts `--root <repo>` to work on a copy instead of this repo.

| Tool | What it does |
| --- | --- |
| `targets.cjs <total> [--json]` | Per-task targets for a bank of `<total>` questions, weighted like the exam, with how many to add and each task's first new ID. Exits 1 if any task is already over target. |
| `validate-batch.cjs <batch.json> [--targets t.json]` | Checks a batch of **new** questions: structure, ID sequence, blocked tokens, near-duplicate wording, answer-length share, and per-task counts when `--targets` is given. Exits 1 on any failure. |
| `apply-review.cjs <batch.json> <review.json>` | Merges a reviewer's `fix` verdicts into `<batch>.final.json` and lists `drop` verdicts that need replacements under the same ID. |
| `insert.cjs <batch.json> [more...]` | Adds new questions to the bank in task-then-ID order. Existing lines are untouched, so the diff only adds lines. |
| `fix-existing.cjs <fixes.json> [--only id,id]` | Corrects questions already in the bank, keeping their IDs. Takes `{id: {q?, e?, o?, o0?}}` or review-style `[{id, fix}]`. |
| `sync-counts.cjs` | Rewrites the question counts in `README.md` and `practice-exam/README.md` from the bank. |

## A typical expansion

```bash
cd practice-exam
node tools/targets.cjs 600 --json > /tmp/targets.json      # 1. what each task needs
#    2. write batches (JSON arrays of {id,d,t,q,o,e}, correct option first), with sources per question
node tools/validate-batch.cjs d1.json --targets /tmp/targets.json   # 3. fix until PASS
#    4. an independent reviewer writes d1.review.json
node tools/apply-review.cjs d1.json d1.review.json         # 5. writes d1.final.json; replace any drops
node tools/validate-batch.cjs d1.final.json --targets /tmp/targets.json
node tools/insert.cjs d1.final.json                        # 6. into the bank
node tools/sync-counts.cjs                                 # 7. docs
npm test                                                   # 8. bank + tools + smoke tests
```

Keep batch and review files out of the repo. Put them in a scratch directory; only the bank and docs
change in a PR. One PR per domain or batch keeps diffs reviewable (AgentGate warns above ~800 lines).

## Notes
- `targets.cjs` splits domains by the exam weights (27/18/20/20/15%) using largest-remainder rounding, then
  spreads each domain's total evenly across its task statements. Leftovers go first to the tasks that
  already have the most questions, so a bigger bank never asks for removals.
- `validate-batch.cjs` fails the answer-length check (correct option longest in more than 35%) only for
  batches of 10 or more. Smaller batches get a warning, because one question swings the percentage.
- The bank's format (valid JSON between `const BANK = [` and `];`, one field per line, sorted by task then
  ID) is defined in one place, `lib/bank.cjs`. If you change it there, run `npm test`. The insert test
  proves existing lines stay byte-identical.
- The near-duplicate check compares wording only. Two questions that test the same idea in different
  words still need a reviewer to catch.
