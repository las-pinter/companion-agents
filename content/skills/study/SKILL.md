---
name: study
description: Writes and maintains one study document (goal, decisions, tasks with size scores, risks, acceptance) from settled interview decisions. Use from the first interview round until the owner accepts the study.
---

# Study

One study per feature holds the goal, the settled decisions, the tasks, the
risks, and the acceptance criteria. Load this skill with **interview** at its
first round: create the study then and fill it in after each round, so a
compaction loses no settled decision.

## Location

Write `study.md` in `<project notes>/studies/YYYY-MM-DD-<slug>/` (date from the
`date` command; a plain kebab-case slug with no date in it). One folder and
one document per feature. Do not edit another study's files unless the task
names that study. The **project-notes** skill owns the path, the
`status.md` stage rules and the reopen, the caps, and the `studies/index.md`
format.

## Skeleton

```markdown
# YYYY-MM-DD - <Feature> - Study

## Goal
## Scope and Non-Goals
## Decisions
## Tasks
## Risks
## Acceptance Criteria
## Open Items
## Side Documents
```

### Decisions

The interview record, one entry per question: the question, the owner's
answer, the decision, and the date. Keep the question numbers stable; do not
delete a deferred question.

### Tasks

One table: `| # | Task | Depends On | Complexity | Acceptance |`

- **Depends On** names earlier task numbers, or `—`.
- **Acceptance** is a verifiable condition (a status code, a number, an
  output), not "works correctly".
- Every task is independently completable. A task with a blocking unknown
  gets an investigation task before it.

### Complexity Scale

Score each task on two axes, written `size / unknowns` (for example
`Medium / Low`), or `unknown` when you cannot estimate. The companion's
review trigger reads this score.

- **Size:** Small (one file or function), Medium (a few files in one area),
  Large (many files, or more than one area).
- **Unknowns:** None, Low (one question with an obvious answer), Medium (a few
  questions or an unverified assumption), High (a blocking unknown).

### Risks

One table: `| Risk | Score | Mitigation |`. Score each risk Low, Medium, High,
or Critical by likelihood and impact. A mitigation says what, when, and who.
A Critical risk blocks the study until mitigated; a High risk needs a
mitigation plan; flag both for the owner. A Medium risk is mitigated or
accepted; a Low risk is noted.

For three or more tasks, mark the critical path: the longest dependency chain.

## Working From the Study

Work the tasks in dependency order. Mark a task done in `status.md` when its
acceptance condition holds and its commit exists. When a task turns out wrong
or incomplete, change the study first, then the code.

## Side Documents

Clearly named `.md` files beside `study.md` hold detail moved out of it;
`reverse_engineering/` holds code-inspection results. List each in
`status.md` and link it from `study.md`. A side document never repeats the
study.

## Before Acceptance

Present the study to the owner only when:

- every task has an acceptance condition and a complexity score, and the
  dependencies have no cycle;
- every High or Critical risk has a mitigation;
- no `[NEEDS CLARIFICATION]` marker remains, and work can start with no
  follow-up question;
- the text follows **persona-free-documents**.
