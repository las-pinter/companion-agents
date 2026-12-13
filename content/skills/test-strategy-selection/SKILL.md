---
name: test-strategy-selection
description: Chooses the test level for a change (static, unit, integration, contract, end-to-end) and the seam to test at. Use when deciding what tests a change needs.
---

# Test Strategy Selection

## Push Down

Write each test at the lowest level that gives the confidence the change
needs. A higher level adds run time and flakiness, not confidence.

| Question the test answers | Level |
|---|---|
| Is the code well-typed and lint-free? | Static (the language gate) |
| Does this function do what it should? | Unit |
| Do these components work together? Is the migration reversible? | Integration |
| Is the API contract still compatible with its consumers? | Contract |
| Can a person actually complete this flow? | End-to-end |
| Is this performance-sensitive path fast enough? | Benchmark |

Use more levels where a failure costs more: money, auth, stored data,
security, and concurrency get integration or contract tests on top of unit
tests; cosmetic code gets the lowest level that catches a regression.

Mock external dependencies in unit tests; use the real ones in integration
tests. Coverage is a signal, not a goal: when the project gate enforces a
number, that number is the gate.

## Seams and the Red-Green Loop

A **seam** is the public boundary where a test observes behavior without
reaching inside. Tests live at seams, never against internals.

- Name each seam before writing its test, and say in one line what it
  catches and what it misses. Agree it with the owner when the seam changes a
  public interface or a study's acceptance tests; otherwise state it in the
  report and continue.
- Work in vertical slices: one test, then the least code that passes it, then
  the next test. Do not write a batch of tests first against imagined
  behavior.
- Red before green: see the test fail before the code that makes it pass.
- Refactoring is not part of the loop; it belongs to its own refactor task,
  after the loop.

## GUI Tests Under Xvfb

Xvfb has no window manager, so a window does not get focus by itself. Send
`xdotool windowfocus <win>` (or the same call in the test harness) before you
send keys. When a key test fails under Xvfb with no focus step, do not report it
as a product defect before a re-run with the focus step.
