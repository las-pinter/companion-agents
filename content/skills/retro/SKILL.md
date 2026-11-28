---
name: retro
description: Print-only blameless retrospective of the current companion session - the AAR spine, a 16-dimension sweep, and routed actions. Run it with /companion-agents:retro.
disable-model-invocation: true
---

## Platform branch

If your system context says `Running in Kiro CLI`, first read
`{{COMPANION_AGENTS_KIRO_SKILL_DIR}}/references/kiro.md`. It names the script that
prints this session's facts and says which parts of this file apply. Write
nothing durable either way.

If your system context says `Running in Pi`, the `/retro` message carries the
session facts. Use them as the evidence; the **Session Facts** table below is
Claude Code's and does not apply.

# Retro

## Purpose

Review the current session and print the result in chat. Write nothing
durable.

On Pi, `/retro` gathers the session facts (tool calls, changed files, the
elapsed-time block, compactions, reviews, and every permission decision) and
sends them with the path of this skill. On Kiro CLI, `/retro` loads this skill. On Claude Code,
`/companion-agents:retro` starts the same work.

The spine is the After Action Review (AAR). It has four parts:

1. What was supposed to happen.
2. What actually happened.
3. What was right and what was wrong.
4. What to do differently next time.

The framing is blameless. Name the system, not the agent. A cause is a
condition to change, not a person to blame.

## When to Run

Run this skill when the owner types `/companion-agents:retro` or asks for a
session retrospective. Run it yourself, in this session; do not hand it to a
subagent.

## Session Facts

| Item | Value |
|------|-------|
| Session id | `${CLAUDE_SESSION_ID}` |
| Transcript | `~/.claude/projects/<cwd-slug>/${CLAUDE_SESSION_ID}.jsonl`. The slug is the working directory with each character that is not a letter or a digit changed to `-` (`/home/dev/project` → `-home-dev-project`). Subagent transcripts (the review runs) are in `~/.claude/projects/<cwd-slug>/${CLAUDE_SESSION_ID}/subagents/*.jsonl`. |
| Transcript format | JSON Lines. Each line is one message or event. Tool results hold the permission denials. Each assistant message holds a `message.usage` object. A `system` line with `subtype: "compact_boundary"` marks a compaction and carries `compactMetadata` (`trigger`, `preTokens`, `postTokens`). |
| Permission rules | The `permissions` block of `~/.claude/settings.json`, `.claude/settings.json`, and `.claude/settings.local.json`, and the companion-agents PreToolUse hook (`platforms/claude/scripts/doctrine.ts` in the plugin folder). |
| Permission audit log | None. The hook writes `doctrine.log` in the plugin data folder only when `COMPANION_AGENTS_DEBUG` is set. Use it as evidence only if it exists. |
| Cost source | The `message.usage` fields: `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, and `cache_read_input_tokens`, in the session and subagent transcripts. They give token counts, not money. Report the totals. |
| Duration source | The elapsed-time block: `model`, each `tool <name>`, `reviewer`, and `unattributed`, with each share of the session. On Pi and Kiro it is already in the session facts; on Claude Code compute it from the transcript timestamps. |

## Review Scope

Review these sources only:

- The current session.
- The task notes files this session worked on.
- The project session logs of the three most recent days.
- The project `summary.md`.
- The project `rules/` folder.

Do not scan earlier sessions. For a repeated-mistake check, use the session logs
entries named above and the git history in reach.

## Write Model (Print Only)

This retro writes no durable artifact:

- No report file and no `retro/` folder.
- No new skill and no skill edit.
- No session log.
- No permission rule.

Do not edit files, start a review, or commit. The retro reports and proposes
in chat only.

## Step 1: Collect Evidence

Collect evidence from these sources:

| Source | Location | Holds |
|--------|----------|-------|
| Session context | Live context | Messages, tool calls, denials, user turns |
| Session transcript | See Session Facts | Tool calls, timestamps, usage, compactions |
| Task notes | `<project notes>/tasks/` | Plan, decisions, pins, compaction log lines, when an adapter or the agent wrote one |
| Session logs | `<project notes>/session-logs/<day>/` | Earlier sessions: work, decisions, open items |
| Project notes | `<project notes>/` | `summary.md`, `rules/`, studies |
| Git history | Repo working tree | `git log`, `git diff`, `git status` |
| Permission rules | See Session Facts | Current allow, ask, and deny rules |
| Tool histogram | Session transcript | Tool calls by name, denials by reason, review runs |

The session start text names the project notes folder. The permissions,
tooling, and plan dimensions use those counts.

The repeated-mistake check reads the session logs files named in Review Scope.

For a large transcript file, read only the fields you need. Do not load the
whole file into context.

## Step 2: Sweep the 16 Dimensions

Sweep every dimension below. Ask the listed question for each one. Keep the
sweep internal. Print only a dimension with evidence.

| # | Dimension | Question |
|---|-----------|----------|
| 1 | Outcome and goals | Did the session reach the stated goal, and what was left undone? |
| 2 | Permissions and security | Which actions were denied or needed approval, and which rule caused it? |
| 3 | Tooling and workflow | Which tool calls repeated, failed, or used a workaround? |
| 4 | Prompt and steering quality | Which user instruction was ambiguous or caused a wrong turn? |
| 5 | Context management | What context was missing, stale, or too large? |
| 6 | Cost and latency | What did the session cost, and which turn or review run dominated? |
| 7 | Error handling and recovery | Which error was handled well, and which recovery was slow? |
| 8 | Testing and verification | Was the change verified by an external signal, or only by the agent? |
| 9 | Communication and reporting | Was the final report clear, complete, and free of false claims? |
| 10 | Plans and estimates | Did the plan match the work, and where did it diverge? |
| 11 | Knowledge and skill gaps | What did the agent not know that it needed? |
| 12 | Repeated mistakes | Which mistake appeared before in session logs or git history? |
| 13 | Update-surface routing | For each lesson, which surface should change? |
| 14 | Plan upkeep | Did the task notes or the study change before the work changed, or after? |
| 15 | Compaction and recovery | Did a compaction lose something the reload did not bring back? |
| 16 | Bottleneck | Which activity held the largest share of elapsed time, and what would removing it buy? |

### Routing a Lesson

- A mechanical mistake (a fixed syntactic pattern, a banned API, an import
  shape, a file location) gets a check, never a prose rule: a linter rule, a
  pre-commit hook, or a CI job.
- A judgement call gets a rule, and only when no check can express it.
- A steering file that has grown past about 1,000 lines gets navigation
  pointers, not more prose.
- A repository with no guardrail (no pre-commit hook and no CI job running its
  lint, typecheck, and test command) is itself a finding.

### Cost Data

Use the token totals from the Cost source in Session Facts. When the
transcript cannot be read, skip dimension 6 and say so in the output.

### Duration Data

The elapsed-time block groups time by activity. The largest aggregate total is
the bottleneck candidate; a single large gap is not the basis.

On Claude Code, compute the block once from the transcript timestamps:

- `model`: the gap ending at an assistant message.
- `tool <name>`: the gap ending at that tool's result.
- `reviewer`: the span from the start of the review to its verdict. On Pi and
  Kiro the start is the review-start marker and the end is the review entry.
  On Claude Code the start is the assistant message that launches the review
  (or the first timestamp in the reviewer subagent transcript) and the end is
  the reviewer's completion. Do not count that span again as `tool Task` or
  `model`.
- `unattributed`: every other gap, including user think time, a stalled ask,
  and a compaction pause.

Print `- elapsed: <total>` and the five largest activities, largest first,
with their share; fold the rest into `  - other: <total> (<share>)`. Use the
same duration shape as the facts: `45s`, `12m 40s`, `1h 2m`. When the
transcript has fewer than two timestamps, print no block and treat dimension
16 as a blind spot.

On Pi and Kiro, the session facts carry the block; use it as printed.

## Step 3: Print Findings

Print 3 to 5 findings, never more than 5. Print only a dimension with
external evidence. Drop a dimension with no evidence. If fewer than 3
dimensions have evidence, print the ones that do. Never invent a finding to
reach 3.

A finding must still be open at session end. A finding whose fix landed in
this session is not a finding.

Each finding has exactly these parts, in this order:

- An observation.
- ONE external evidence item.
- One Starfish lens: **Less of** or **More of**.
- An impact: high, normal, or low.
- One update surface.
- The plausible causes.

For a finding, high changes the next session, normal refines a practice, and
low is optional polish.

### Evidence Anchor

Every finding cites one external evidence item. Use a git diff, a test result,
a permission denial, or a session cost record. A session log or a
transcript count is also evidence.

Never anchor a finding to the agent's own self-grade. A self-grade is not
evidence.

### Plausible Causes

List the plausible causes for a failure. A failure can have more than one valid
cause. Do not claim one decisive cause or one decisive step.

### Starfish Lens

Use only the two lenses **Less of** and **More of**. Do not add Keep, Stop, or
Start labels.

### Update Surface

Route each finding to one surface from this set:

| Surface | Holds |
|---------|-------|
| skill | A reusable procedure. |
| notes | A project note, a rule, or a session log: a stored fact, decision, or lesson. |
| prompt | A user instruction or a steering message. |
| permission | A permission rule. |
| tool/workflow | A tool call or a workflow step. |
| test | A test case or a check. |
| process | A team or repo process. |

Use one surface per finding. A skill is only for a reusable procedure. Do not
route every lesson to a skill.

### Permissions Evidence Limit

The permissions dimension uses transcript denials, the settings files, and the
hook rules. State this limit when the dimension prints. Do not claim a
permission audit log.

After the findings, print the dimension numbers that had no external evidence,
or print `none`. This line is the blind-spot report.

## Step 3.5: Name the Bottleneck

After the blind-spot line, print exactly one bottleneck.

A bottleneck is the activity with the largest share of the elapsed-time block:
`model`, a `tool <name>`, `reviewer`, or `unattributed`. Use the block; do not
pick a single large gap instead.

Cite one external evidence item: the activity's elapsed line and share, a
denial count, a review run, a compaction count, a token total, or an earlier
session log path. A self-grade is not evidence.

When the facts carry no timing evidence, replace the Bottleneck block with
`Bottleneck: none - <reason>` and include 16 in the blind-spot line.

### Recurrence

Read the session logs named in Review Scope. When one earlier log shows the
same activity as the constraint, label the bottleneck `recurring` and name that
log. Otherwise label it `session-only`.

### Elimination

Propose one elimination, taking the highest rung that fits:

1. **Remove** the step, rule, permission ask, or redundant check that created
   the constraint.
2. **Reduce** its demand when it must stay: narrow the scope, batch calls,
   cache, or lower the frequency.
3. **Automate** it only when removal and reduction both fail.

A recurring bottleneck takes a durable surface: a rule, check, permission, or
workflow that prevents it next time. A session-only bottleneck may take a
one-off action.

The elimination is one of the actions in Step 4. It counts inside the 1 to 3
actions; it is not a second list.

Name the activity, step, rule, permission, or tool. Never blame the agent.

## Step 4: Print Actions

Print 1 to 3 actions. Each action has one owner and one next step. When a
bottleneck prints, its elimination is one of these actions and does not add a
fourth.

### Rules Folder Check

The retro checks the project `rules/` folder for a rule the session created,
one it updated, and one it retired. It prints each rule action it finds, with
the rule file name. A printed rule action counts inside the Step 4 list of 1
to 3 actions. It does not add a second list.

The folder holds at most 8 files and 200 lines in total. At 8 files or 200
lines, the printed action names the rule to retire or the two rules to merge.
The same edit makes that change.

When the session caused a lesson that no rule holds, the retro proposes the
missing rule action as an action. The owner is the companion, in a later turn
after the owner agrees.

## Output Shape

Print the AAR sections, then the findings, the blind-spot line, the bottleneck,
and the actions.

```text
## Retro

### What was supposed to happen
...

### What actually happened
...

### What was right and wrong
...

### What to do differently

Findings (3-5):
1. Observation ...
   Evidence: <one external item>
   Lens: More of ...
   Impact: <high, normal, or low>
   Surface: <one surface>
   Plausible causes: ...

Blind spots: <the dimension numbers with no external evidence, or "none">

### Bottleneck

Constraint: <the activity with the largest elapsed-time share>
Evidence: <one external item>
Recurrence: <session-only | recurring (earlier log: path)>
Elimination: <remove | reduce | automate> <what and why>

Actions (1-3):
1. Owner: ... - Next step: ...

Cost: <the token totals, or "transcript not readable">
```
