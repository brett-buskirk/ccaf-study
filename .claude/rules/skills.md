---
paths:
  - ".claude/skills/**"
  - ".claude/commands/**"
---
# Project skills

Project skills live in `.claude/skills/<skill-name>/SKILL.md` and are shared with everyone who clones the
repo. This repo is about passing the Claude Certified Architect exam, so a skill here should be useful
**and** teach. Configuring skills is itself exam content (task statement 3.2).

## Before you write one
- Pick a name that isn't `map-module` or `team-review`. Those are sample skills in Build 2's solution,
  and they become visible when an agent works in that folder.
- Decide who invokes it:
  - Claude, when the description matches, is the default.
  - Users only: `disable-model-invocation: true`. Use this for anything with side effects.
  - Claude only: `user-invocable: false`.
- Decide what it may touch. Use `allowed-tools` to pre-approve tools it needs without prompts, and
  `disallowed-tools` to remove tools it must not use. **`allowed-tools` does not restrict anything.**

## Writing it
- **`description`** carries the main use case first. The description and `when_to_use` together are cut
  off at 1,536 characters in the skill listing. Pattern: "Does X. Use when the user asks Y or Z."
- Keep `SKILL.md` under ~500 lines. Every line costs context each time it loads.
- Put long material in supporting files next to `SKILL.md`: references, examples, and scripts under
  `scripts/`. Point to each one from `SKILL.md` so Claude knows when to read it, and use
  `${CLAUDE_SKILL_DIR}` in paths. Scripts are executed, not loaded into context.
- For a skill that should run in isolation, use `context: fork`, optionally with `agent:`.
- Check every frontmatter field against the current skills docs
  (https://code.claude.com/docs/en/skills). Unknown fields are ignored silently.

## Content rules still apply
- **Public sources only.** No content from the official exam guide.
- Exam-era answers carry "(Current tooling: …)" hedges.
- Never spell out AgentGate-blocked tokens literally (see `CLAUDE.md`).
- A skill that quizzes or teaches should build on what's already in the repo instead of duplicating it:
  the practice-exam bank in `practice-exam/ccaf-practice.html` (read its format in
  `.claude/rules/practice-exam.md`), the build guides, and `.claude/references/question-authoring.md`.

## Shipping it
- One skill per PR, with `--assignee brett-buskirk` and the `enhancement` label.
- In the PR, show the skill running: the prompt you used and what it did. If the skill includes scripts,
  include a way to test them.
- Mention the skill in the root `README.md` if learners are meant to use it.
