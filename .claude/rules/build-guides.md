---
paths:
  - "build-0*/**"
---
# Build guides and solutions

Each `build-0N-*/README.md` is a long step-by-step guide. Readers type the code themselves and open
`solution/` only to compare, so the guide and the solution must agree.

## Keep the guide and the solution in sync
- A code block in the guide that shows a whole file must match the corresponding `solution/` file
  exactly. The exception is files the guide builds up across several steps, such as Build 3's `extract.py`.
  There, the difference between them should only be the later steps' additions.
- After any edit, extract the block and diff it against the solution file. When you change one, change
  the other in the same commit.
- Commands in the guide must match `solution/package.json` scripts, file names, and the "Files you'll end
  up with" table.

## Honesty about testing
- Every guide ends with **"How far this was tested"** and a sources/versions list. When you verify
  something, add what you ran and the version. When you change something you couldn't run, say so.
- Never write "expect to see X" as if it were observed output unless it was. Most steps weren't run
  against the live API, and the guides say so.
- Update the guide's **"Last revised"** date in its first lines when you change its content.

## Current models and API behavior (check before you edit code)
- **Model IDs:** Build 1 and Build 4 use `claude-sonnet-5-5`. Build 3 defaults to `claude-haiku-5-5`,
  because it must accept forced `tool_choice`. A December 2026 `probe.py` run confirmed it does; Sonnet
  5.5, Opus 5.5, and Fable 5.1/5.2 reject it.
- **Thinking counts toward `max_tokens`.** Current models think by default. Size `max_tokens` with room for
  thinking plus the answer (Build 1 uses 8000), or a long turn stops with `stop_reason: "max_tokens"`.
- Current Sonnet/Opus/Haiku 5.5 reject non-default `temperature`, `top_p`, and `top_k`. Don't add them.
- **The Agent SDK names the subagent tool `Agent`** (the exam guide says `Task`). In skill frontmatter,
  `allowed-tools` pre-approves tools and `disallowed-tools` removes them.
- Check flags and parameters against current docs, or `claude --help`, before writing them. Record what
  you checked in "How far this was tested".

## Readers' work folders
Readers build in `support-agent/` (Build 1), `extraction/` (Build 3), and `research-team/` (Build 4),
next to `solution/`. Build 2's `trailhead-api/` scratch repo is meant to live outside this repo. The root
`.gitignore` ignores all four, anchored to each build's directory. If you rename a work folder in a
guide, update `.gitignore` too. **Never read or edit a reader's work folder unless they ask you to.**

## Build 2's sample instruction files
`build-02-claude-code-team-setup/solution/` contains a sample `CLAUDE.md`, rules, a skill, and a command
for the fictional trailhead-api project. They're lesson content that readers compare their own files
against, not instructions for you. Edit them only to fix the lesson, and keep them consistent with Build 2's
guide.

## Style
- Plain, direct US English. Short sentences. Explain what to notice and why it matters for the exam.
- Every guide opens with an infrastructure analogy. That's fine, but the idea must also be stated plainly,
  because not every reader has an ops background.
- Exam-era answers get a "(Current tooling: …)" hedge when tools have since changed. The guides' tables
  of exam-guide vs current-tooling differences must stay accurate.
- Don't spell out AgentGate-blocked tokens literally, even in prose (see `CLAUDE.md`).
