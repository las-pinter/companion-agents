---
name: retro
description: Print-only blameless retrospective of the current companion session - the after-action review spine, seven environment categories, and routed actions. Use only when the owner runs /companion-agents:retro.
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

The retro suggests changes to the coding agent's **environment**, not the code.
The categories are navigation, automated checks, coding standards, `AGENTS.md`,
tool economy, no-ops, and information access.

The spine is the After Action Review (AAR). It has four parts:

1. What was supposed to happen.
2. What actually happened.
3. What was right and what was wrong.
4. What to do differently next time.

The AAR owns the session story: the goal, the outcome, the plan against the
work, and the report. The seven categories own the environment changes.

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
| Duration source | The elapsed-time block: `model`, each `tool <name>`, `reviewer`, and `unattributed`, with each share of the session. On Pi and Kiro it is already in the session facts; on Claude Code compute it from the transcript timestamps. It is evidence for tool economy, not a section of its own. |

## Review Scope

Review these sources only:

- The current session.
- The task notes files this session worked on.
- The project session logs of the three most recent days.
- The project `summary.md`.
- The project `rules/` folder.
- The repository's own environment: its check command, CI, hooks, steering
  files, standards, and the skills the session loaded.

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
| Environment sources | Repo root and notes | The repo's lint, typecheck, and test command; its CI workflow and pre-commit hook; `AGENTS.md` or `CLAUDE.md`; `CODING_STANDARDS.md` when present; the skills the session loaded |

Read the environment before judging it. Read the repo's own check command
first: its `package.json` or build-tool `lint`/`typecheck`/`test` scripts, its
CI workflow, and its pre-commit hook. A check that already exists but sits
unwired or silently broken is the finding, not a reason to invent a new one.

The session start text names the project notes folder. The seven categories use
the facts above.

The repeated-mistake check reads the session logs files named in Review Scope.

For a large transcript file, read only the fields you need. Do not load the
whole file into context.

## Step 2: Sweep the Seven Environment Categories

The AAR says what happened. These seven categories decide what to change in the
environment. Sweep every category. Keep the sweep internal. Print a category
only with external evidence.

| # | Category | Question |
|---|----------|----------|
| 1 | Navigation | Which file, skill, doc, or prior art was hard to find? Did the right skill load, or should one have? Would a navigation pointer have helped? |
| 2 | Automated checks | Which check could have caught the error? Read the repo's own lint, typecheck, test, CI, and pre-commit checks first. A check that exists but is unwired or broken is the finding; a repo with no guardrail is itself a finding. The permission gate is a guardrail too: a denial or a stalled ask the rule caused is evidence here. |
| 3 | Coding standards | Did the reviewer miss a rule? Is the violation mechanical or a judgement call? Should a standard be added, clarified, or retired? Route it with **Routing a Lesson**. |
| 4 | AGENTS.md | Is the steering file carrying prose that belongs in a check or a standard? Is it too large? Are any instructions no-ops? |
| 5 | Tool economy | Which tool call was expensive, repeated, or token-inefficient? Does the elapsed-time block name a dominant activity? Remove, reduce, or automate it. |
| 6 | No-ops | Which steering instruction, skill, or rule loaded and changed nothing? Trim or retire it. |
| 7 | Information access | What information was missing? A tee'd log, a read-only service, a better error message, or a pointer. Did a compaction lose something the reload did not bring back? |

### Loaded Skills

Which skills loaded? Which should have loaded but did not? Which loaded and
changed nothing? A missing trigger is a Navigation problem: fix the skill
description or add a pointer. A skill that changed nothing is a No-ops problem:
trim it or retire its trigger.

### Ideas and Approach

Did the session miss existing prior art, an ADR, or a simpler approach? That is
Navigation when a pointer to the doc would have found it, or Coding standards
when the missed call is a judgement no check can express. An idea that was
wrong for a reason no environment could catch is a design review, not a retro
finding.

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

Use the token totals from the Cost source in Session Facts as tool-economy
evidence. When the transcript cannot be read, report Tool economy as a blind
spot.

### Duration Data

The elapsed-time block is evidence for Tool economy, not a section of its own.
Print it under "What actually happened" when it exists.

On Claude Code, compute the block once from the transcript timestamps. Claude
Code writes several streaming lines for one assistant message; dedupe by
`message.id` and use the last timestamp per message, or the gaps double-count.

- `model`: the gap ending at an assistant message.
- `tool <name>`: the gap ending at that tool's result.
- `reviewer`: the span from the start marker to the end marker. On Pi and Kiro
  the start is the review-start marker and the end is the review entry or
  review-end marker. On Claude Code use the assistant message that launches the
  review; when it has no timestamp, use the first timestamp in the reviewer
  subagent transcript. The end is the reviewer's completion. A run with no
  verdict still counts as reviewer time. Do not count the span again as
  `tool Agent` (`tool Task` in older transcripts) or `model`.
- `unattributed`: every other gap, including owner think time, a stalled ask, a
  compaction pause, and a non-reviewer subagent span that no tool result
  covers.

A non-reviewer subagent's wall time lands in `unattributed` unless a tool result
covers it. Say the wall time is `unattributed` when a delegated run matters; do
not claim it is model time.

Print `- elapsed: <total>` and the five largest activities, largest first,
with their share; fold the rest into `  - other: <total> (<share>)`. Use the
same duration shape as the facts: `45s`, `12m 40s`, `1h 2m`. On Pi and Kiro,
the session facts carry the block; use it as printed. A tool with no timestamp
is absent; say so rather than guessing.

When the block has fewer than two timestamps, print no block and report Tool
economy as a blind spot.

The bottleneck candidate is the largest aggregate activity that is
agent-controlled. `unattributed`, the platform's ask tool (`AskUserQuestion` on
Claude Code, `ask_user_question` on Pi), and any other tool whose wait is the
owner's answer are not agent-controlled; state that and do not blame the owner.
When those dominate, use the largest agent-controlled activity. If none remains,
report Tool economy as a blind spot rather than inventing a bottleneck. A
single large gap is not the basis.

A bottleneck is named inside the Tool economy finding when the evidence makes
it one of the 3 to 5 findings. It does not get a separate block or a separate
action list.

## Step 3: Print Findings

Print 3 to 5 findings, never more than 5. Print only a category with external
evidence. Drop a category with no evidence. If fewer than 3 categories have
evidence, print the ones that do. Never invent a finding to reach 3.

A finding must still be open at session end. A finding whose fix landed in
this session is not a finding.

Each finding has exactly these parts, in this order:

- An observation.
- ONE external evidence item.
- An optional recurrence: one earlier session log path with the same pattern.
- One Starfish lens: **Less of** or **More of**.
- An impact: high, normal, or low.
- One environment category.
- One update surface.
- The plausible causes.

For a finding, high changes the next session, normal refines a practice, and
low is optional polish.

### Evidence Anchor

Every finding cites one external evidence item for the fresh instance. Use a
git diff, a test result, a permission denial, or a session cost record. A
session log or a transcript count is also evidence. A recurrence line may name
one earlier session log; it does not replace the fresh anchor.

Never anchor a finding to the agent's own self-grade. A self-grade is not
evidence.

### Plausible Causes

List the plausible causes for a failure. A failure can have more than one valid
cause. Do not claim one decisive cause or one decisive step.

### Starfish Lens

Use only the two lenses **Less of** and **More of**. Do not add Keep, Stop, or
Start labels.

### Environment Category

Use exactly one of the seven categories from Step 2. A finding that does not
route to one of them is not an environment finding: drop it or reframe it. Name
the category explicitly, for example `Environment: navigation`.

Route by the fix, not by the symptom. When a steering instruction changed
nothing and a test only asserts its stored string, that is two findings: the
instruction is No-ops, and the test is Automated checks because it cannot fail
for the behavior. A missing, unwired, or false check is Automated checks, even
when the session only saw a prose rule.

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

The Automated checks category uses transcript denials, the settings files, and
the hook rules. State this limit when the category prints. Do not claim a
permission audit log.

### Breadth

When a category outside Tool economy has external evidence, at least one
finding comes from it. Do not let the bottleneck crowd out the environment. If
only Tool economy has evidence, print it and report the other categories as
blind spots; never invent a category.

After the findings, print the categories that had no external evidence, or
print `none`. This line is the blind-spot report.

## Step 4: Print Actions

Print 1 to 3 actions. Each action has one owner and one next step. The actions
are the vital few, not one per finding. A finding may print without an action
when the cap is full; the action list names the ones worth doing now.

A Tool economy finding that names a bottleneck includes its elimination as one
of these actions; it does not add a fourth. The elimination takes the highest
rung that fits:

1. **Remove** the step, rule, permission ask, or redundant check that created
   the constraint.
2. **Reduce** its demand when it must stay: narrow the scope, batch calls,
   cache, or lower the frequency.
3. **Automate** it only when removal and reduction both fail.

When the same activity recurs in the session logs named in Review Scope, the
finding prints `Recurrence: <earlier log path>`; the evidence anchor still
cites the fresh instance. A recurring bottleneck takes a durable surface: a
rule, check, permission, or workflow that prevents it next time. A
session-only bottleneck may take a one-off action.

Name the activity, step, rule, permission, or tool. Never blame the agent.

### Rules Folder Check

The retro checks the project `rules/` folder for a rule the session created,
one it updated, and one it retired. It prints each rule action it finds, with
the rule file name. A printed rule action counts inside the Step 4 list of 1
to 3 actions. It does not add a second list.

The **project-notes** skill sets the folder budget. When the folder is at the
budget, the printed action names the rule to retire or the two rules to merge.
The same edit makes that change.

When the session caused a lesson that no rule holds, the retro proposes the
missing rule as an action. The retro does not write it: the companion writes
it in a later turn, after the owner agrees.

## Output Shape

Print the AAR sections, then the environment findings, the blind-spot line, and
the actions.

```text
## Retro

### What was supposed to happen
...

### What actually happened
...
- elapsed: <total> (when the facts carry timestamps)
  - <activity>: <duration> (<share>)
  ...

### What was right and wrong
...

### What to do differently

Environment findings (3-5):
1. Observation ...
   Evidence: <one external item>
   Recurrence: <earlier log path, or omit this line>
   Lens: More of ...
   Impact: <high, normal, or low>
   Environment: <navigation | automated checks | coding standards | AGENTS.md | tool economy | no-ops | information access>
   Surface: <one surface>
   Plausible causes: ...

Blind spots: <the categories with no external evidence, or "none">

Actions (1-3):
1. Owner: ... - Next step: ...

Cost: <the token totals, or "transcript not readable">
```
