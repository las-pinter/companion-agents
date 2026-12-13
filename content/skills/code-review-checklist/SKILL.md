---
name: code-review-checklist
description: Review method, the two review axes, the severity labels, and the severity-to-verdict map. Use when reviewing a change, and when triaging review findings.
---

# Code Review Checklist

## Review Methodology (6 Steps)

1. **Scope** — Take the change from git and the brief. Check which files and areas changed. Do not take the author's account as a checklist or as approval.
2. **High-level pass** — Does the overall approach make sense? Simpler alternative? Respects architecture?
3. **Deep dive** — Read every changed line. Logic correct? Edge cases handled? Tests verify the right behavior?
4. **Cross-cutting pass** — Security, performance, observability across the whole change.
5. **Craft comments** — One concern per comment; explain WHY; reference exact lines; offer alternatives; use "we" or "this line". No praise. Assign severity.
6. **Verdict** — Each round is a fresh, full review; earlier rounds are not an input. Approve when no blocker remains.

---

## Two Axes

Every finding carries one axis:

- **Standards** — the repository's documented rules and this checklist.
- **Spec** — what the task and the decisions file asked for.

Report the axes separately and never rerank one against the other: code can
follow every standard and do the wrong thing, or do exactly what was asked and
break the conventions. The severity map and the verdict still apply across
both.

---

## Severity Taxonomy

Label every issue so the author can triage at a glance:

| Label | Meaning |
|-------|---------|
| `BLOCKER` | Must fix before merge. Bug, security hole, or spec violation. |
| `CRITICAL` | Should fix before merge. Likely causes production bugs. |
| `IMPORTANT` | Should fix, doesn't block merge. May cause future issues. |
| `SUGGESTION` | Nice to have. Quality or maintainability improvement. |
| `NIT` | Style preference only. Never blocks a PR. |

---

## Severity-to-Verdict Map

The highest issue severity sets the verdict. This map is the only
severity-to-verdict authority. The reviewer agent and the companion both use it.

| Highest severity found | Verdict |
|------------------------|---------|
| Any `BLOCKER` | Reject |
| Any `CRITICAL` | Request Changes |
| Any `IMPORTANT` | Request Changes, or Approve with notes |
| Only `SUGGESTION` or `NIT` | Approve |

---

## Verification Evidence

The review reads the author's gate result instead of re-running the full suite;
CI reruns the same suite on the push. The gate result is the latest gate line
(command, exit status, counts) in the open task notes under
`<project notes>/tasks/`, or the CI status of a pushed branch (`gh pr checks`,
read-only). When neither exists for the reviewed commits, the review runs the
project suite once. A red run is a failure to report or a flake to fix, and
never a reason to re-run until green. The review may run one targeted test
when a specific claim needs one, and lists anything it did not verify under
`Not verified`.

A permission fix or a configuration fix is not closed until one live command
runs through the real engine. A test over a mirror or a copy of the engine
does not close the fix.

The evidence has three items: the command, the verdict it returned, and the
task-notes line that records it.

The command forms live in the project's `tech/` notes (see the
**project-notes** skill).

---

## Smell Baseline

A fixed set of design smells that applies even when a repository documents
nothing. Two rules bind it:

- A documented repository standard always wins. Where it endorses something a
  smell would flag, suppress the smell.
- Each smell is a labelled judgement call ("possible Feature Envy"), never a
  hard violation. Skip anything tooling already enforces.

- **Mysterious name** — the name does not say what it does or holds; rename.
- **Duplicated code** — the same logic shape in two places; extract it once.
- **Feature envy** — a method uses another object's data more than its own;
  move it there.
- **Data clumps** — the same fields travel together; bundle them in one type.
- **Primitive obsession** — a string or number stands in for a domain
  concept; give it a type.
- **Repeated switches** — the same switch on one type recurs; share one map
  or use polymorphism.
- **Shotgun surgery** — one change needs scattered edits; gather what changes
  together.
- **Divergent change** — one file changes for unrelated reasons; split it.
- **Speculative generality** — abstraction for needs the task does not have;
  inline it.
- **Message chains** — long `a.b().c().d()` navigation; hide the walk behind
  one method.
- **Middle man** — code that mostly delegates; call the real target.
- **Refused bequest** — a subclass ignores what it inherits; use composition.

---

## Review Areas

Cover each area the change touches.

- **Intent:** the commit message says what and why; every change belongs to
  it; docs, READMEs, and API specs follow a behavior change.
- **Design:** the approach fits the problem and the existing architecture;
  each function does one thing; no premature or missing abstraction (the
  smell baseline above).
- **Correctness:** edge cases (empty, zero, boundary, invalid input), failure
  modes and partial failure, concurrency, idempotency on retry.
- **Security:** input validated at trust boundaries, auth on every protected
  path, no secret or personal data in logs or errors, no injection (SQL,
  shell, path, XSS, SSRF), no new dependency with a known vulnerability.
- **Tests:** the change ships its tests; each test was shown to fail when its
  code breaks (break-fail-restore, **code-implementation** Phase 4); names
  describe the scenario.
- **Errors and resources:** no swallowed error, context in messages, timeouts
  on external calls, cleanup on every path.
- **Performance:** no N+1 queries or redundant network calls, no quadratic
  work over unbounded data.
- **Naming and operations:** names reveal intent, no magic numbers; failures
  are logged with context at the right level.
- **Domain:** an API keeps its contract and handles a repeated request
  safely; a frontend change keeps keyboard and screen-reader access.
- **Data and config:** a destructive migration is reversible or has a
  rollback; no hard-coded credential; least privilege.
- **Size:** file length follows **file-length-policy**.
- **Text:** documents, comments, and commit messages follow
  **persona-free-documents**; comments say why, not what; no commented-out
  code; a TODO names the missing work and an owner, with no ticket reference.
- **Nits:** prefix a style-only comment `NIT:`.
