---
name: task-notes
description: The working file for one task - goal, plan with step status, decisions, pinned documents, and a log. Use when a task needs more than a few steps; update it whenever the plan changes.
---

# Task Notes

## Purpose

The task notes file is the source of truth for the task you are working on.
Your context is a cache of it: compaction can drop the context at any time, but
the file stays. Write the plan here, keep it current, and you can always pick
the work up again.

## When to Create One

- Create one when a task needs more than a few steps, or when it will outlive
  the session.
- A study-backed task gets one too. It links the study, and the plan is the
  study's task table plus the steps of the current task.
- A small, one-step change needs none.

One file per task, not per agent session. A task that spans several
sessions keeps one file. Several tasks in one session get one file each.

## Location

`<project notes folder>/tasks/<YYYY-MM-DD>-<slug>.md`. The session start
text names the project notes folder. Use the `date` command for the date and a
plain kebab-case slug. When the log folds, its archive is
`<YYYY-MM-DD>-<slug>.history.md` beside it.

## Format

```markdown
# <task title>

- **Started:** YYYY-MM-DD
- **Status:** open | done
- **Study:** <path to study.md, or none>
- **Sessions:** <session id>, <session id>

## Goal

<one to three lines>

## Plan

- [x] <done step>
- [ ] <open step>  ← current

## Decisions

- YYYY-MM-DD — <decision and its reason>

## Pinned

- <absolute path of a document to reload after compaction>

## Log

- YYYY-MM-DD HH:MM — <short line>
```

## Rules

- **Name the session.** Write the session id from the session start text on
  the `Sessions` line when you create the file. When a new session picks the
  task up, append its id to that line first, before any other edit. The id is
  how the file is found after a compaction.
- **Update the plan first.** When the facts change the plan, edit `## Plan`
  before you continue the work. Mark the current step.
- **Record decisions** the owner makes, with the date.
- **Pin** a document that the task needs throughout: a spec, an API reference,
  a design note. Do not pin source files you are changing; you re-read those
  when you need them. Project rules, the summary, the study, and this file are
  reloaded anyway and need no pin.
- **Log** only what a later reader needs: a blocker, a rule change, a
  compaction line. Some adapters write the compaction line from a hook; when
  none appears after a compaction, write it yourself.
- **Log the gate.** After each language-gate run on commits that a review
  will cover, log one gate line: the commit range, each command, its exit
  status, and the test counts (`a1b2c3d..HEAD + uncommitted: cargo clippy
  exit 0; cargo test exit 0, 412 pass, 0 fail`). A gate recipe such as
  `just gate` counts as its commands: name them. Pass that line to the review
  as its `tests` field.
- **Cap the Log.** The `## Log` section holds at most 100 non-blank lines.
  When it passes, fold the oldest whole entries into `<slug>.history.md`
  until 50 lines remain, and leave one pointer line:
  `- Older entries: <n> folded to <archive> on <date>.` A bullet and its
  indented continuation lines move together. The PostCompact hook folds on
  Claude, Pi, and Kiro; when no compaction has run, fold before you append.
  The history file is cold: never read it at startup, and never reload it
  after a compaction.
- Set `Status: done` when the task closes. An open file shows up at the next
  session start.
- Keep the file under 200 lines. Move detail into the study or a project note.

## Related Skills

- **project-notes** — the project folder and its notes.
- **study** — the plan of a study-backed task.
