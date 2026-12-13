# Review on Kiro CLI

You are the companion. The review runs in a separate context with the
`ca-reviewer` sub-agent, so it judges the change without your reasoning.

## Steps

1. Build the brief. Run this with the shell tool, from the repository root:

   ```sh
   node --experimental-strip-types --no-warnings {{COMPANION_AGENTS_KIRO_ROOT}}/platforms/kiro/scripts/review.ts "<scope>" --files="<paths>" --task="<task>" --tests="<gate line>"
   ```

   `<scope>` is a ref, a commit range, or paths: `@{u}` covers the unpushed
   commits plus the uncommitted change, and an omitted scope is the
   uncommitted change only. Do not pass `HEAD`; `git diff HEAD...HEAD` is
   empty. `--files` lists the paths you changed, `--task` is the task notes
   title, and `--tests` is your latest gate line (the commit range, each
   command with its exit status, the test counts); leave out one you do not
   have. The script cuts anything that is not a fact, fills a missing `Task`
   and `Decisions` from the project notes, and prints the reviewer task. It
   writes its warnings (dropped text, a derived field) to stderr; tell the
   owner those in one line.

   Do not build the brief yourself: the script owns the cut and the derived
   fields.

2. Start the `ca-reviewer` sub-agent with the printed task verbatim. Do not
   add a checklist, your own risk list, or your reasoning: the brief says what
   was done and where, never what to check.

3. Print the reviewer's text in chat. Its `## Verdict` line is the result: an
   `Approve`, `Request Changes`, or `Reject`, with findings.

4. Fix the findings in one batch. Then run the review again on the new change.
   A re-review is a fresh full review with the same brief; nothing from the
   earlier review is passed to it.

## Rules

- The reviewer is read-only. Its shell cannot write and it has no file-write
  tool.
- No gate reads the verdict: a commit and a push run without a prompt. Push
  non-trivial work only after an `Approve`; a review that asked for changes
  needs the fixes, or the owner's word, first.
- Never review your own change in place of the sub-agent.
