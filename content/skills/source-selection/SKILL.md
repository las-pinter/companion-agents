---
name: source-selection
description: Chooses the research source for a question outside the repository - Context7 for library APIs, DeepWiki for repository internals, Exa or the built-in web search for current information and practice. Use before external research.
---

# Source Selection

## Tool Names

This skill names the capability (Context7, DeepWiki, Exa). Use the tool names
that the session lists; each harness names MCP tools its own way. The
companion-agents repository holds a sample server setup in
`config/mcp.json.example`.

A session may lack some of these servers. Skip a source the session does not
list and take the next one in the fallback chain; the built-in web search and
web fetch tools stand in for Exa. Say which sources you used and which were
missing.

## Step 0: Check the Notes First

Research that outlives the session lives in the project notes as
`tech/<slug>.md` (**project-notes** skill). Read the `tech/` note names first:

- a note covers the question → reuse it, unless the topic is volatile;
- a note covers part of it → name the gap and extend that note;
- nothing fits → research, and write a `tech/` note when the finding is worth
  keeping, with dated sources.

A **volatile** topic changes after the note's date: versions, release notes,
prices, availability, live documentation, news. Re-run the search for it,
compare with the note, and update the note. When unsure, treat it as volatile.

## Step 1: Pick the Source

| The question | Source |
|---|---|
| How to use a library: API, parameters, config, a version | Context7 (resolve the library id first; pin the version when one is named) |
| How a GitHub repository works inside | DeepWiki, with the exact `owner/repo` |
| Current information: news, releases, trends | Exa or web search, limited to the last 12 months from today's `date` |
| Community practice, comparisons, tutorials | Exa or web search; verify API claims with Context7 |
| An error message | Exa or web search for issue threads, then DeepWiki for the code |
| No clear starting point | Exa or web search, then narrow |

Write an Exa query as a description of the ideal page ("blog post comparing X
and Y performance this year"), not as keywords.

## Step 2: Fall Back

When a source gives weak results (few relevant hits, the wrong version, no
specifics), take the next one: the source from Step 1 → the next best source
in the table → Exa or web search → a page fetch on the most promising URLs.
When all of them fail, report what was tried.

## Rules

- Restate the question before you search when it is ambiguous.
- When a search gives nothing useful, say so, then try one other query
  before you move down the fallback chain.
- Cite every source with its date: the publication date when known, else the
  access date. Do not fabricate a source, a version, an API name, or a fact.
- When sources conflict, show the conflict; do not pick a side silently.
- Synthesize; do not paste raw results. Name the sources used.
