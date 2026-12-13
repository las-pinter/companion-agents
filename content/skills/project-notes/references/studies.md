# Study Lifecycle

No script writes these files. Write them with the file tools.

A study has five stages: `draft`, `ready`, `in-progress`, `done`, and
`abandoned`. The stage names what the study is doing, not what the document
contains.

- **draft** — the study is still being written or revised, and the owner has
  not accepted it.
- **ready** — the owner accepted the study, and the decisions are settled. The
  tasks are to be worked.
- **in-progress** — the tasks of the study are being worked.
- **done** — every task is closed, and the work the study describes is
  complete.
- **abandoned** — the owner stopped the study. It may replace any stage at any
  time.

`blocked` is not a stage. Blocking lives in the `Blocked by` field, which is
independent of the stage. A study can be `ready` and blocked at the same time.

## `status.md` format (one per study folder)

```markdown
# <Study Title> — Status

- **Stage:** draft | ready | in-progress | done | abandoned
- **Updated:** YYYY-MM-DD
- **Next action:** <one line>
- **Blocked by:** <none | short reason>
- **Side documents:** <list, or none>

## History

| Date | Stage | Note |
|------|-------|------|
| YYYY-MM-DD | draft | folder created |
| YYYY-MM-DD | ready | owner accepted the study |
| YYYY-MM-DD | in-progress | first task started |
```

Rules:

1. Create `status.md` in the same action that creates the study folder. A new
   study starts at `draft`.
2. Move the stage in order: `draft` → `ready` → `in-progress` → `done`. The
   owner's acceptance moves it from `draft` to `ready`. The start of the next
   open task moves it from `ready` to `in-progress`. On a reopened study, that
   is the next open task that starts after the reopen. The close of the last
   task moves it from `in-progress` to `done`. The stage `abandoned` may
   replace any stage at any time.
3. Reopen a `done` or `abandoned` study to `ready` when the owner orders more
   work on it. This is the only edge into a closed stage's past, and it lands
   on `ready` alone. The normal order then carries the study forward. The
   reopen writes one History row that quotes the owner's reason. It also
   rewrites the `Next action` field.
4. Append one History row on every stage change.
5. Update the `Updated` field on every `status.md` write.
6. List each side document in the `Side documents` field.
7. Create `status.md` only for new studies. Do not backfill the archived plans.

## `studies/index.md` format (one per project)

```markdown
# Studies — <project>

| Study | Stage | Updated | Path |
|-------|-------|---------|------|
| <title> | draft | YYYY-MM-DD | `studies/YYYY-MM-DD-<slug>/` |
```

Rules:

1. Add one row when you create a study folder.
2. Update the row's `Stage` and `Updated` whenever you write `status.md`.
3. Put the newest study on top. Use no script.

## Legacy studies

Archived studies live in `studies/legacy_studies/`. Move an old study folder
there when the owner asks. Read an archived study only when a task names it.
Never migrate an archived study back.
