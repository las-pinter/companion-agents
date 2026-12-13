---
name: project-notes
description: Persona-free project notes for each repository under `agent-notes/project-notes/<project>/` - rules, summary, tech notes, and studies. Use at session start to read the rules and summary, and when a significant discovery or an owner correction should be recorded.
---

# Project Notes

Plain, persona-free records about each repository: architecture,
conventions, lessons, rules, and studies. Every line must earn its place.

## Storage

```
<USER_HOME>/agent-notes/
├── project-notes/
│   └── <project>/
│       ├── summary.md
│       ├── glossary.md
│       ├── features/<slug>.md
│       ├── bugs/<slug>.md
│       ├── tech/<slug>.md
│       ├── releases/<version>.md      (one note per release)
│       ├── audit/<slug>.md            (one note per audit)
│       ├── rules/<slug>.md            (one rule per file)
│       ├── tasks/YYYY-MM-DD-<slug>.md  (task-notes skill)
│       ├── tasks/YYYY-MM-DD-<slug>.history.md  (cold log archive; never read at startup)
│       ├── session-logs/YYYY-MM-DD/<HHMM>-<session>.md  (wrap-up skill)
│       ├── visuals/YYYY-MM-DD/<HHMM>-<slug>.<ext>  (visualize skill)
│       └── studies/
│           ├── index.md
│           ├── legacy_studies/
│           └── YYYY-MM-DD-<slug>/
│               ├── study.md
│               ├── status.md
│               ├── <side-doc>.md
│               └── reverse_engineering/
```

- A bare name such as `rules/` means that path inside the project folder.
  Take paths from this block; do not search the repository for one.
- `<USER_HOME>` is the owner's home folder. `<project>` is the name of the
  folder that holds the repository's shared git directory, so every worktree
  maps to one project; outside a git repository it is `common`. The session
  start text names the resolved folder; do not derive it by hand.
- Note files use plain slugs with no date (`regexp-tool-permissions.md`);
  release notes use `<version>.md`; study folders use `YYYY-MM-DD-<slug>`.

## Reading

1. At session start, read the `rules/` folder in full in file-name order,
   then `summary.md`, then the session logs and open task notes the session
   start text lists.
2. Read `studies/index.md` and one `status.md` only when the task names a
   study; read an archived study in `studies/legacy_studies/` only when the
   task names it.
3. Read any other note only when a task names it. One exception: read
   `glossary.md` before naming a domain term in code or a note, and when
   reviewing a change that uses domain terms.

## Writing

| Path | When to write |
|------|---------------|
| `summary.md`, `features/`, `bugs/`, `tech/` | On a significant discovery or an owner correction. |
| `glossary.md` | When the owner corrects a term, or the code contradicts the name. |
| `releases/`, `audit/` | One note per release or audit. |
| `rules/` | When a rule is created, updated, or retired. |
| `visuals/` | When the owner runs the visualize command; one file per run. |
| `studies/` | See the **study** skill and Studies below. |

- The first time in a repository with no project folder: read the repository,
  then create the folder and `summary.md`. Create subfolders only as needed.
- Update only on noteworthy changes, not on every commit. Make targeted edits
  with the file tools; do not grow a note needlessly.
- A bug note lives in `bugs/` only while the bug is open; remove it when the
  bug is resolved, since the session logs hold the history. A shipped
  feature's note may be removed or consolidated.
- Session logs record activity; project notes store knowledge.

## Rules Folder

`rules/` holds short general rules for one project, one rule per file. The
folder is the list; there is no index.

```markdown
# <rule title>

- **Date:** YYYY-MM-DD
- **Importance:** high | normal | low

<one to three lines of rule text>
```

- **high:** the rule prevents broken work or lost data. **normal:** it keeps
  the work consistent. **low:** optional guidance that breaks nothing if
  ignored.
- **Budget:** at most 8 files and 200 lines in total. When the folder is
  full, retire one rule or merge two in the same edit, then write the new one.
- Write, update, or retire a rule in the session that finds it, and record
  the reason in the task notes.
- **Startup guard**, after the folder read and before the first task: count
  the files and their total lines, re-read each rule against the current
  tree, and report each breach to the owner with the measured value and the
  limit. No repository test can read the notes tree, so this procedure is the
  check.

## Summary and Caps

```markdown
# <repo-name>

## Overview
- **Purpose:** <one-line description>
- **Repo:** <owner/repo or local path>

## Architecture
- <key directories/files and their purpose>

## Conventions
- <commit style, branch naming, code patterns>

## Lessons Learned
- <discoveries, gotchas, what worked>
```

Omit a section with nothing notable; no "Last worked on" field. Hard
ceilings: `summary.md` 50 lines; each feature, bug, tech, release, or audit
note and each study side document 300 lines (split the topic); `study.md` 500
lines (split the study); `glossary.md` 100 lines (never split).

## Glossary

`glossary.md` holds the project's vocabulary for agents, beside `summary.md`:

```markdown
# Glossary — <project>

| Term | Meaning | Code home | Not this |
|---|---|---|---|
| <term> | <one line> | <file or skill, or none> | <wrong synonyms the agent used> |
```

One line per meaning; a term that needs a paragraph belongs in `tech/`. No
implementation details or decisions. `Not this` names the wrong synonyms the
agent actually used; that column changes its habits.

## Studies

The stages, the `status.md` and `studies/index.md` formats, the reopen, and
the legacy archive are in `references/studies.md`. Read it before you create a
study, change its stage, or archive one.
