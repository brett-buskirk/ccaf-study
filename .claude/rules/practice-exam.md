---
paths:
  - "practice-exam/**"
  - "index.html"
---
# Practice exam

`practice-exam/ccaf-practice.html` is the whole quiz: markup, styles, script, and the question bank, in
one file. People download it and open it offline from `file://`, often on a phone. Keep it that way:

- **One self-contained file.** No external scripts, stylesheets, fonts, or network calls. The quiz never
  sends data anywhere, and the page says so.
- **Phones first.** Check layouts at 360px and 320px wide, in light and dark themes. At 360px the tab row
  is already near its limit.

## The question bank
- It's the `BANK` array. Everything between `const BANK = [` and `];` must stay **valid JSON**: no
  comments, and no trailing comma after the last question. The tests parse it that way.
- Each question is one block, one field per line, so a diff shows each changed field on its own lines.
  The fields are exactly `id`, `d`, `t`, `q`, `o`, `e`.
- **`o[0]` is always the correct answer.** The page shuffles options at display time. Exactly 4 options.
- **IDs are permanent.** Saved progress and History refer to questions by `id`, and answers whose `id`
  disappears are dropped on load.
  - Never renumber or reuse an ID.
  - To replace a question, give the new one a new ID. To fix wording, edit in place and keep the ID.
- New IDs continue each task's sequence (`2.5-18` follows `2.5-17`). Keep the bank sorted by task, then
  ID, so additions show up in the diff as contiguous added lines.
- **Size and weights:** 500 questions, split by the exam's domain weights: 135 / 90 / 100 / 100 / 75
  (27 / 18 / 20 / 20 / 15%), with 12–20 per task statement. If you add questions, keep the proportions.
- How to write and review questions is in `.claude/references/question-authoring.md`. Read it before
  adding or changing any question. It covers sources, quality rules, hedging, and the writer-then-reviewer
  process.

## Counts in the docs
The About tab computes its counts from the bank. These don't, so update them when the bank size changes:
- `practice-exam/README.md`: the "What's in it" bullet, the domain table, and the "The bank has N fixed
  questions" tip.
- `README.md`: "It's an N-question quiz".

## Saved data (don't break returning users)
- Progress is stored under the localStorage key `ccaf-practice-v1`: `{ v, log, focus, filter }`.
- Each `log` entry is `{ id, ok, at, a?, guess? }`. `a` is the **text** of the chosen option, not its
  index. Entries saved before the History tab existed have no `a`.
- The theme is stored under `ccaf-practice-theme`, separately from progress, so erasing or importing
  progress never changes it.
- If you change the saved format, change the key, or migrate old data on load.
- Import merges entries, deduplicated by `id` + `at`. It never overwrites.

## Maintenance tools
`practice-exam/tools/` holds the bank tools: per-task targets, batch validation, applying review verdicts,
insertion that leaves existing lines untouched, fixing existing questions by ID, and syncing the README
counts. Use them instead of hand-editing the bank for anything beyond a one-line fix. See `tools/README.md`.

## Tests (run before every PR that touches this folder)
```bash
cd practice-exam && npm install && npm test
```
- **`test/bank.cjs`** checks the structure of every question:
  - unique IDs that match their task;
  - domain matches task;
  - four distinct options;
  - real question and explanation text;
  - no extra fields;
  - no AgentGate-blocked tokens;
  - every task statement has questions.

  It also reports how often the correct option is the longest, so length doesn't give the answer away.
  It **can't** tell whether an answer is right.
- **`test/tools.cjs`** runs every tool in `tools/` as a real CLI against a temp copy of the repo. It
  proves insertion leaves existing lines byte-identical and that validation catches planted problems.
- **`test/analyze.cjs`** runs the `analyze-ccaf` skill's script (`.claude/skills/analyze-ccaf/scripts/`)
  against made-up progress files. The script reads exported progress and repeats the page's scoring
  rules, so if you change the saved format, `stats()`, the score bands, or the `DOMAINS` table, update
  the script and this test in the same PR.
- **`test/smoke.cjs`** drives the page in jsdom: answering, every tab, History, About links, theme
  switching, erase. Counts in its checks come from the bank. Never hard-code a question count in a test.
- **jsdom doesn't paint.** For any visual change, take real screenshots with headless Chromium (Playwright)
  at 360px, 320px, and 1024px, in light and dark. Install it in a scratch directory, not in the repo.
  Measure layout facts, such as whether the tab row overflows, instead of estimating them.

## GitHub Pages
- Pages serves `main` from the repo root. The live URLs are
  `https://brett-buskirk.github.io/ccaf-study/practice-exam/ccaf-practice.html` and the root, which
  redirects there via `index.html`.
- `.nojekyll` must stay. Without it, Jekyll treats `${{ … }}` in Build 2's guide as template syntax and
  blanks it out.
- After a merge, check that the Pages build finished: `gh api repos/brett-buskirk/ccaf-study/pages/builds/latest`.
