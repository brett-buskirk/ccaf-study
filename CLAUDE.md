# CLAUDE.md — ccaf-study

Shared instructions for every AI agent and every person working in this repo. It's committed and loaded
into every Claude Code session here, so keep it about **the project**, not about you, and keep it short.
Detailed rules live in `.claude/rules/` and load only when you work on matching files (see the map below).

**Personal preferences go elsewhere:**
- `~/.claude/CLAUDE.md` holds your preferences for every project: tone, explanation style, editor habits.
- `CLAUDE.local.md` at the repo root holds your notes for this project only, such as machine paths or
  tooling. It's gitignored.
If a personal preference conflicts with a rule here, this file wins for anything that touches the shared repo.

## What this repo is
Unofficial, MIT-licensed study material for the **Claude Certified Architect – Foundations** exam: four
hands-on build guides and a 500-question practice exam. The repo is public, and the practice exam is
served from `main` by GitHub Pages. It is not affiliated with Anthropic.

| Path | What it is |
| --- | --- |
| `README.md` | Entry point for learners. Links every build and the practice exam. |
| `build-0N-*/README.md` | Step-by-step build guides. Each maps steps to exam task statements (e.g. 2.3). |
| `build-0N-*/solution/` | Finished code for each guide. It must match the guide's code blocks. |
| `build-0N-*/{support-agent,extraction,research-team,trailhead-api}/` | Readers' own work folders. Gitignored; never commit them. |
| `practice-exam/ccaf-practice.html` | The whole quiz in one self-contained file, including the question bank. |
| `practice-exam/test/` | Dev-only tests: `cd practice-exam && npm install && npm test`. |
| `index.html`, `.nojekyll` | GitHub Pages. The root URL redirects to the quiz, and Jekyll is off. |
| `.claude/rules/` | Path-scoped rules for this repo (see below). |
| `.claude/skills/analyze-ccaf/` | Learner-facing skill: turns exported quiz progress into a study report. Tested by `practice-exam/test/analyze.cjs`. |
| `.claude/references/` | Longer reference docs that rules point to. Not loaded automatically. |
| `.claude/settings.json` | Shared Claude Code settings: excludes Build 2's sample instruction files (see Gotchas). |
| `.github/workflows/agentgate.yml`, `.agentgate.yml` | AgentGate, the PR guardrail. |

**Rules that load automatically when you touch matching files:**
- `.claude/rules/practice-exam.md`: the bank format, tests, counts, storage, and the single-file constraint.
- `.claude/rules/build-guides.md`: keeping guides and solutions in sync, honest testing notes, and current models.
- `.claude/rules/skills.md`: how to add a project skill under `.claude/skills/`.

## How work gets done
- **Never commit to `main`.** It's protected: PRs are required, force-pushes and deletion are blocked,
  and commits must be **signed**. Work on a branch, open a PR, then **stop and let the maintainer
  (`brett-buskirk`) merge.** Never merge your own PR, even when checks are green.
- **Branch names:** `feat/…`, `fix/…`, `docs/…`, `chore/…`, `ci/…`.
- **Commits:** signed (SSH signing shows **Verified**), with a clear what-and-why message. If an agent
  authored the commit, end it with `Co-Authored-By: <model name> <noreply@anthropic.com>`, naming the model
  that actually did the work. Never copy a hard-coded name.
- **Wire every issue and PR on creation:** `--assignee brett-buskirk` and one label from the taxonomy
  below. This repo is standalone, with no project boards or Linear.
- **Small, reviewable PRs:** one focused change each, ideally under ~800 changed lines, which is
  AgentGate's advisory size limit. Ship tests or validation in the same PR as the change they cover.
- **Merges:** the maintainer may squash or create a merge commit. Don't depend on either.
  - Merged head branches are deleted automatically.
  - A PR stacked on another PR's branch is retargeted to `main` when that branch is deleted. Don't assume
    a stacked PR has landed in `main` until you've checked.
  - Prefer independent PRs that merge cleanly in any order. Trial-merge them, for example with
    `git merge-tree`, before claiming they do.
- **When in doubt,** open the PR and hand it back. The maintainer owns the merge and the final call.

**Labels:** `needs-triage` · `approved` · `chore` · `ci` · `dependencies` · `security` · `release` ·
`breaking`, plus GitHub's defaults (`bug`, `documentation`, `enhancement`, …). Add a new label
deliberately, with a description.

## Guardrails
- **Secrets.** The builds call the Claude API with a key. Never commit a key or a `.env` file; read keys
  from the environment, the way the guides do. Secret scanning and push protection are on, but they're a
  backstop, not the control. Never paste a key into an agent conversation either.
- **AgentGate blocks** a PR that adds a secret or one of three code tokens **on any added line, including
  prose and Markdown**:
  - the JavaScript evaluate-a-string call followed by an opening parenthesis;
  - the git flag that skips commit hooks;
  - Node's child-process exec call followed by an opening parenthesis.

  Describe them in words instead. `practice-exam/test/bank.cjs` builds these patterns from pieces for the
  same reason.
- **AgentGate warns, but doesn't block,** on out-of-scope edits, oversized diffs, dependency changes, and
  source changes without a matching test.

## Content policy
- **The official exam guide is off limits.** It's marked confidential.
  - Don't add it to the repo, quote it, or work from it.
  - New guide text and new practice questions come from **Anthropic's public documentation**
    (platform.claude.com, code.claude.com, docs.claude.com, modelcontextprotocol.io) and the repo's own
    material.
  - Referring to task statement numbers and domain names is fine; they're already throughout the repo.
- **Exam-era vs current tooling.** Some exam-era answers no longer match current tools. Teach the exam
  answer, because that's what's graded, but never present outdated behavior as current fact. Add a hedge:
  "(Current tooling: …)". The known differences are in the root README's table and in
  `.claude/references/question-authoring.md`.
- **Accuracy over volume.** Check concrete facts (flags, parameters, file paths, limits, model IDs)
  against current docs before you write them. If you can't verify a detail, leave it out or say it's
  unverified.
- **Honest testing notes.** Each build guide's "How far this was tested" section says what was actually
  run. Never imply a live API run that didn't happen. Report failures and skipped steps plainly.
- **Models.** Use current model IDs (`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`), unless a
  build needs an older model for a documented reason. For example, Build 3 needs a model that accepts
  forced `tool_choice`, and its `probe.py` checks which ones do.
- **Positioning.** The material is unofficial. Use Anthropic's names only to say what it's for, with no
  logos or implied endorsement. Credit and contact info are in the README.

## Gotchas
- **Build 2's solution contains sample instruction files** for a fictional project:
  `trailhead-api/CLAUDE.md`, `trailhead-api/.claude/rules/`, `home-directory/.claude/CLAUDE.md`, a skill,
  and a command. They are **study material, not instructions for this repo.**
  - `.claude/settings.json` excludes the sample CLAUDE.md files and rules with `claudeMdExcludes`.
  - The sample skill (`map-module`) and command (`team-review`) can still show up while you work in that
    folder. Don't use them for repo work, and don't reuse those names.
- **Glob and Grep aren't in Claude Code's default tool set on macOS, Linux, or WSL**; search runs through
  Bash. That matters for the guides' examples and for practice questions.
- **`--allowedTools` pre-approves tools; it doesn't restrict them.** Use `--tools` and `--disallowedTools`
  to restrict. Build 2's CI reviewer shows the pattern.
- **The practice exam is served from `main`.** A merged change goes live within minutes, so treat every
  merge to `practice-exam/` as a deploy.

## Memory
Auto memory is per person and per machine. Anything the team needs to know belongs in this file, a
rule, or a reference doc, not in someone's memory folder. If you find yourself correcting an agent the
same way twice, the correction probably belongs here.
