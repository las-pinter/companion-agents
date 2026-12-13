---
name: commit-hygiene
description: Final check of the commit chain - classify the commits, verify the final tree, squash workarounds, fold review fixes, and batch re-reviews. Use before every push or pull request, and when review findings are fixed.
---

# Commit Hygiene

## Purpose

A task can have many fix-ups. The history then holds workarounds,
dead ends, and commits that undo each other. Review the whole chain before
the work is done.

## When to Run

1. Before any push or pull request.
2. When review findings are fixed: fold each fix into the commit it fixes
   (see Fold a Fix).

## Checks

### 1. Commit-History Hygiene

List the commits since the task base.

```bash
git log --oneline <base>..HEAD
```

Classify each commit:

| Class | Meaning |
|-------|---------|
| value | Adds intended work |
| fix-up | Fixes a previous commit |
| undo | Reverts a previous commit |
| dead end | Tries a path that is later dropped |
| contradiction | Changes what another commit states |

Flag every fix-up, undo, dead end, and contradiction.

### 2. Net Diff

The final tree is what ships. Read the net change.

```bash
git diff <base>..HEAD
```

Confirm the net change is intended. Confirm no workaround scaffolding stays.

### 3. Final Tree Verification

Run the project's language gate (as **code-implementation** defines it) on
the final tree. It must pass. Re-run it after any squash or fold.

Phase 4 of **code-implementation** owns the run after each change. This skill
owns the final-tree run and the squash run.

### 4. Plan State

Confirm the task notes mark the finished steps with their commit IDs. The
session log is written later, at wrap-up; do not check it here.

### 5. Clean Tree

Run `git status`. The tree must be clean. Confirm no stray file, debug
print, or temp artifact remains.

## Squash

Fold a fix-up into the commit it fixes. Drop a dead end by squashing it
away; the net diff stays. Do not keep a commit that only fixes the
previous commit.

1. Propose the smallest coherent grouping and the final commit count.
2. Ask the owner to approve the grouping.
3. Confirm no commit after the base is pushed: `git rev-list --count
   <base>..HEAD` and `git rev-list --count <base>..HEAD --not --remotes` must
   print the same number. A difference means a remote holds part of the
   range: stop. The base itself may be pushed.
4. Run `git reset --soft <base>`. Re-commit in the target grouping.
   The repository's own contribution rules own the commit form. When the
   repository has no commit rule, ask the owner before the first commit.
   Unstage a path with `git restore --staged <path>`, or commit one group with
   `git commit <paths>`. Do not use a mixed `git reset`.
5. Re-run the language gate.

## Fold a Fix

To fold one fix into an earlier unpushed commit, without regrouping the
range:

1. Run the unpushed-range check (Squash step 3) for the range from the
   target's parent.
2. When the target is `HEAD` and the tree holds only the fix, run
   `git commit --amend --no-edit` and stop here.
3. Otherwise commit the fix with `git commit --fixup=<target-sha>`.
4. On git 2.44 or later, run `git rebase --autosquash <target-sha>~1`. Older
   git ignores `--autosquash` without `-i`; there the fixup commit stays in
   the chain, and the Squash regrouping folds it before the push. Do not
   prefix the rebase with an environment variable or a `git -c` override:
   the gates ask for both, and in auto mode that ask is not shown.
5. Re-run the language gate.

## Fix Batching

The severity labels come from **code-review-checklist**.

One review round yields one fix batch. Apply it once, then run one re-review
(the **review** skill again), unless the batch earns the diff-only confirm
below.

The change gets that one full re-review. A finding from it that is IMPORTANT or
higher is fixed, and a batch that takes one earns one final re-review. Every
other finding from the re-review is optional polish: apply the parts that stay
close to what the finding asked, and defer a part that would redesign the change
or touch a rule or skill file to a later session. A full review round past these
runs only after a failed test or a failed live probe. A design objection that no
test covers goes to the owner for a decision.

A fix batch gets a diff-only confirm, not a re-review, when all of these are
true:

- Every finding in the batch is NIT or SUGGESTION.
- The batch fixes what the findings name. It does not redesign the change, add
  a feature, change configuration, or change a rule or skill file.
- For each test the batch changes, a new break-fail-restore result line exists
  (**code-implementation**, Phase 4).
- The batch diff is at most about 50 changed lines.
- The language gate passes on the batch.

A batch that fails any of these gets the full re-review. For the diff-only
confirm, read the batch diff once more and confirm it.

## Rules

- One concern per commit.
- Never rewrite pushed history.
- Never push before this check passes.

## Report Format

```
Base: <base-sha>
HEAD: <head-sha>
Commits: <count>

Chain:
  <sha> <subject>  [value]
  <sha> <subject>  [fix-up -> <target>]
  <sha> <subject>  [dead end -> drop]

Target: <count> commits
Grouping:
  <target-1>: <sha>, <sha>
  <target-2>: <sha>

Verification:
  language gate: pass | fail (<command>)

Verdict: READY | SQUASH NEEDED
```
