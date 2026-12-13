---
name: test-case-structure
description: Rules for writing test cases - behavior names, independent expected values, refactor-safe tests, flaky-test handling, and the report form for a production defect a test finds. Use when writing or changing tests.
---

# Test Case Structure

## Principles

1. **Name the behavior, not the implementation.** A test name says what
   context, what action, and what outcome: `rejectsPaymentWhenBalanceInsufficient`,
   not `callsDatabaseQuery`. A longer clear name beats a short vague one; no
   fluff words ("correctly", "properly") and no magic values in names.
2. **One scenario per test.** Split a test that checks two scenarios. Several
   asserts are fine when they check aspects of the same behavior.
3. **The expected value comes from an independent source.** A test that
   recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`,
   a snapshot derived from the implementation) passes by construction and can
   never disagree with the code. Use a known-good literal, a worked example,
   or the spec.
4. **A test that breaks on refactor has coupled to implementation.** When
   behavior has not changed and the test breaks, the test is wrong. Mocks of
   internal collaborators, private methods, and side-channel checks (querying
   the store instead of using the interface) are the usual causes. Use a
   double only for an external, slow, or non-deterministic dependency, and
   prefer a fake to a mock.
5. **Each test owns its data.** No test depends on data another test created
   or on a shared seed; override only the fields the scenario needs.
6. **Parameterized tests hold no branching.** When cases need different
   logic, they are different tests.

The arrange-act-assert rules live in **code-implementation**.

## Flaky Tests

Never use `sleep()`: wait on a condition with an explicit timeout. Fix time,
randomness, and order dependence with fixed seeds, a controlled clock, and
self-contained tests.

A flaky test that cannot be fixed now moves to a non-blocking quarantine with
an owner and a two-week deadline. Not fixed by then: delete it; an untrusted
test is a liability.

## Testing Rules

- When no test suite exists, start with the highest-risk paths (core logic,
  error handling, boundary input) and state the coverage assumptions.
- Back every result claim with evidence: the exact command, the exit code, and
  the counts. Quote every failing test line. When a command did not run, say so.
- Do not weaken or bend a test to make it pass.

## Production Code Issues

When a test fails because of the production code, not the test, flag it in
the report, one block per issue:

``` text
TESTABILITY ISSUE: <file:line> — <why the code cannot be tested as written>
Recommendation: <the refactor that makes it testable>

PRODUCTION BUG: <file:line> — <what is wrong>
Failing behavior: <the test and what it shows>
```

When the fix is in the task's scope, add it to the plan as its own step, then
fix it. When it is out of scope, ask the owner before you change it.

## File Length

Test files follow the **file-length-policy** skill.
