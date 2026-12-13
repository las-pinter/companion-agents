---
name: code-implementation
description: Implementation workflow for a feature, bug fix, refactor, or test - read first, write, prove each new test can fail, and run the language gate. Use for every code change.
---

# Code Implementation

## Phase 1: Orient

- Read the project configs (`package.json`, `pyproject.toml`, `Cargo.toml`,
  `go.mod`) for the language, framework, test runner, and linter.
- Read the convention docs: `AGENTS.md`, the harness's own instruction files
  (`CLAUDE.md`, `.kiro/steering/`), `README.md`, `.editorconfig`.
- The last green gate result is the evidence of the starting state (the gate
  line in the task notes, or CI on the last commit). Do not run the test suite
  before the first edit. When no green result exists for the last commit, say
  so before the first edit, and treat a later failure as possibly old.
- Trace an existing similar feature end to end for the patterns expected.

## Phase 2: Plan

- If an ambiguity changes the outcome, stop and ask. Otherwise decide, state
  the assumption, and continue.
- **Read the complete file before editing it.**
- Name the files, functions, and interfaces that change, and the edge cases:
  empty input, unexpected state, dependency failure, concurrency, permissions.

## Phase 3: Implement

- When a reference implementation, a vendored source, or a design document
  exists for the change, cite its file and line before the first draft, quote
  the exact line, and state how the draft uses it.
- Match the project's patterns and style, not your preference. Search for an
  existing helper before writing a new one.
- Handle every state, not only the happy path: success, error, empty, edge.
  Fail fast, never swallow an error, and give each error message its context.
  Avoid N+1 queries and quadratic work over unbounded data. Names reveal
  intent; no magic numbers.
- Use the type system fully: no `any` and no unchecked cast without a reason.
  Validate input at trust boundaries, parameterize queries and shell
  arguments, and never hard-code a secret.
- Keep the change minimal: no unrelated refactor in the same change.
- Comment why, not what, and keep comments short; a long comment shows the
  code needs a rewrite.
- A bug fix starts with a failing test that reproduces the bug. A refactor
  keeps the tests passing after every small step. Tests follow
  arrange-act-assert with one act per test (**test-case-structure**).

## Phase 4: Verify

Run the quality gate for the project's language. Fix each new issue or warning
before delivering. Report an issue or warning that predates the change to the
owner; when an old warning blocks a gate, the owner decides.

The environment owns the language gate: when a global or project skill covers
it, load that skill and follow it. When nothing covers it, use this order: type
check, lint, tests, build.

**Prove each test can fail.** Do this for each acceptance test the study names,
and for each new test. A compile check, a lint, or a type check is a gate, not a
test. Skip this step for it.

1. Break the code under test by hand.
2. Run the test. See it fail.
3. Restore the code. Run the test again. See it pass.
4. Record one result line: the test name, a one-line description of the break, and `fail` or `pass`.

- One break run can cover several tests that share one guard. Each of those
  tests still gets its own break-fail-restore line. That line names the shared
  break.
- If the test still passes with the code broken, the test is wrong. Fix the test
  before you deliver.
- A bug-fix test that failed before the fix already shows step 2. Record that
  run as the fail result, and the run after the fix as the pass result. Still do step 1 for any other new test.
- Check `git diff` after the restore. The break must not be in the final diff.
- A prose or config change with no test is exempt. Say so in the report.

## Phase 5: Deliver

- Review your own diff first: correctness, edge cases, naming, dead code,
  security.
- Update the docs the change affects: README, API docs, changelog.
- Get the independent review at the points the companion profession names,
  and fix its findings before the push.
- Commit in the repository's commit form.

## Scope Discipline

- Implement the accepted plan, not more. An improvement you see nearby goes to
  the owner as a suggestion, not into the diff.
- When the code contradicts the plan, stop and update the plan (and ask the
  owner when the change alters the outcome) before you continue.
- Surface an ambiguity: ask when it changes the outcome; otherwise state the
  assumption in the report. Never resolve it silently.
- Flag a security-sensitive change (auth, crypto, input validation, secrets)
  to the reviewer and in the report.
- Report a quality problem in existing code you did not change; do not fix it
  unrequested.
- Do not leave a TODO without the missing work and an owner named in the
  report.
