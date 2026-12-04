# Writing and reviewing practice-exam questions

How the practice exam's questions are written, reviewed, and added. Read this before adding or changing
any question in `practice-exam/ccaf-practice.html`. The bank format and tests are in
`.claude/rules/practice-exam.md`.

People use this quiz to find and fix weak spots. **A wrong answer key teaches the wrong thing**, so
accuracy beats volume every time.

## Sources
- **Allowed:**
  - Anthropic's current public documentation: platform.claude.com, code.claude.com, docs.claude.com, the
    Agent SDK docs, and modelcontextprotocol.io;
  - this repo's build guides and solution code;
  - the existing bank, for scope and style and to avoid repeats;
  - the task statement names in the quiz's `TASKS` table.
- **Not allowed:** the official exam guide, in any form. It's marked confidential, and the maintainer
  has decided all new questions come from public sources. Also, don't recreate any scenario a build guide
  labels as an official "Sample question".

## What a good question looks like
The exam is multiple choice, with one correct answer and three distractors, and it's scenario-based. It
tests practical judgment, such as the root cause, the best fix, or the right design or config choice, in
realistic systems built on the Claude API, Agent SDK, Claude Code, and MCP. Ground scenarios in the kinds
of systems the build guides build: a support agent with MCP-style tools, a team's Claude Code setup and CI
review, an extraction pipeline, a coordinator with research subagents, or codebase exploration. Vary the
details so questions don't all feel alike.

1. **One clearly best answer.** An expert must agree the key is right and every distractor is wrong or
   clearly worse. Each distractor should be something a person with partial knowledge might pick: a real
   feature misapplied, a common misconception, or a fix for a different problem.
   - No "all/none of the above".
   - Avoid NOT/EXCEPT stems.
   - No joke options.
2. **Correct today.** Verify every concrete fact against current docs: parameters, `stop_reason` values,
   `tool_choice` modes, CLI flags, file paths, settings and frontmatter keys, hook events, limits, prices,
   and MCP conventions. If you can't verify a detail, rewrite the question so it doesn't depend on it.
3. **Breadth.** Spread a task's questions across different sub-topics and question types: diagnose a
   failure, choose a design, pick a config location, spot an anti-pattern, predict behavior. Don't test an
   idea that another question in the same task already tests, even with different wording.
4. **Style.** Plain US English. Stems of one to three sentences. Options parallel in grammar and similar
   in length and detail. Explanations of one to three sentences that say why the key is right and, where
   useful, why the most tempting distractor is wrong.
5. **No giveaways.**
   - Don't echo a stem keyword only in the key.
   - Don't put absolutes ("always", "guarantees") only in distractors.
   - Don't make the key the only hedged or detailed option.
   - Don't pad distractors with filler to even out lengths. Reviewers catch that, and it's its own
     giveaway.
   - Across a batch, the key should be the longest option about 20–30% of the time. `npm test` reports the
     overall figure.
6. **Blocked text.** Never write the three AgentGate-blocked tokens (see `CLAUDE.md`). Describe them
   instead.
7. **Model names:** avoid them unless the question needs one. If it does, use current IDs.

## Exam-era vs current tooling
Where the exam's era and current tools disagree, teach the exam answer, but add
**"(Current tooling: …)"** to the explanation. Never state outdated behavior as current fact. Prefer to
avoid these points in new questions altogether. The known differences:

| Topic | Exam era | Current tooling |
| --- | --- | --- |
| Forcing a tool call | `tool_choice` `any` or a named tool works everywhere | Sonnet 5.5, Opus 5.5, Fable 5.1/5.2 reject it (400). It works with adaptive thinking, but not with manual `thinking: {type: "enabled"}`. |
| Subagent tool | `Task` | Named `Agent` in the current Agent SDK |
| Skill `allowed-tools` | Restricts the skill's tools | Pre-approves tools; `disallowed-tools` removes them |
| `argument-hint` | Prompts for an argument | Only shows an autocomplete hint |
| Subagent memory | Every invocation starts fresh | Fresh by default, but can be resumed |
| Path-scoped rules | Load when a matching file is edited | Load when a matching file is read or edited |
| Few-shot count | Two to four examples | Current docs: 3–5 examples |
| Glob and Grep | Standard built-in tools | Left out by default on macOS, Linux, and WSL; search runs through Bash |
| Edit with a non-unique match | Fall back to Read then Write | Retry with more context or `replace_all`; full Write is the last resort |
| Schema-shaped output | Tool use with a JSON schema | Structured outputs (`output_config.format`, `strict: true`) constrain output to the schema |

When you find a new difference, add a row here and to the root README's table.

## Process for adding questions
This is how the 150 → 500 expansion was done. Repeat it for any sizable batch. The commands are in
`practice-exam/tools/` (see its README), run from `practice-exam/`.

1. **Targets.** Work out how many questions each task statement needs so the domain proportions hold
   (135 / 90 / 100 / 100 / 75 at 500). New IDs continue each task's sequence.
   `node tools/targets.cjs <total> --json > targets.json`
2. **Write** in batches, one domain or a few task statements each. For every question, record the sources
   used (doc URLs or repo paths), so a reviewer can check them.
3. **Validate structure** before review: exact counts per task, sequential IDs, the six fields, 4 distinct
   options, no blocked tokens, no near-duplicate stems against the existing bank, and the
   longest-option share. `node tools/validate-batch.cjs batch.json --targets targets.json`
4. **Independent review.** A different agent or person reviews each batch without seeing the writer's
   reasoning, only the questions and their cited sources. The reviewer checks every question against
   current docs and returns, for each question that isn't fine:
   `{id, verdict: fix|drop, severity, problem, fix}`.
   - Severities: `wrong-key`, `ambiguous`, `stale`, `inaccurate`, `giveaway`, `duplicate`, `off-topic`,
     `nit`.
   - Fixes are minimal and include only the changed fields. If `o` changes, all four options are given,
     with the correct one first.
5. **Apply** the fixes. Replace each dropped question **under the same ID**, so counts and sequences stay
   exact, then have the replacement reviewed too. `node tools/apply-review.cjs batch.json review.json`
6. **Insert** into the bank in task-then-ID order without touching existing lines. Update the doc counts
   and run `npm test`: `node tools/insert.cjs batch.final.json && node tools/sync-counts.cjs && npm test`.
   Corrections to existing questions use `node tools/fix-existing.cjs fixes.json`.
7. **One PR per domain or batch**, under about 800 changed lines. In the PR, list what review found and
   changed, any hedges added to existing questions, and the questions that rest on judgment rather than a
   doc statement, since those are the ones most worth a human read.

## Reviewer checklist
For every question: Is the key right and the single best answer? Is any distractor also defensible? Are
the stem, options, and explanation factually current? Is there an exam-era claim without a hedge? Does the
explanation agree with the key? Can a test-wise reader spot the key without knowing the material? Does it
test its task statement? Does it repeat an idea already in the bank?
