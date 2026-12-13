---
name: regression-identification
description: Finds the existing tests a code change affects and the new tests it needs to close coverage gaps. Use after a code change, before choosing which tests to run and write.
---

# Regression Identification

## 1. Name the Changed Units

Read the change with `git diff` and tag each unit:

- `[ADD]` new code, `[MOD]` changed code, `[DEL]` removed code;
- `[REF]` restructured with behavior unchanged;
- `[CFG]` configuration or environment.

Note whether an interface, a contract, or a data schema changed.

## 2. Trace Dependents

For each changed file, find its direct callers and importers, the tests of
the changed module, and the tests of those callers. Follow transitive callers
while each step still reaches code the change can break.

## 3. Check Existing Coverage

| Changed unit | Check |
|---|---|
| Changed function | A test calls it with the inputs the change touches. |
| Changed behavior | No test still asserts the old behavior. |
| Removed code | Its tests are removed or rewritten, not left passing on nothing. |
| Error path | The changed error handling has a test. |

Run the affected existing tests, not only the new ones. A test updated for new
behavior must assert the new behavior, not merely pass.

## 4. Name the Gaps

| Gap | Level for the new test |
|---|---|
| New code with no test | Unit |
| Behavior changed, tests unchanged | Unit, plus integration where callers depend on it |
| Bug fixed with no test that reproduces it | The lowest level that shows the bug |
| Refactor that lowered coverage | A characterization test at the old seam |
| Integration point or interface changed | Integration or contract test over every caller |
| Dependency upgraded | The full integration suite |
| Data schema migrated | Migration forward and rollback, then data integrity |

Choose any other level with **test-strategy-selection**.

## Rules

- Do not mark a change done before the affected existing tests ran.
- Every fixed bug gets a test that reproduces it; the fix is not complete
  without it.
- A refactor keeps coverage the same or raises it.
