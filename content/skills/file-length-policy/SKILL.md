---
name: file-length-policy
description: File-length tiers, exemptions, and the counting rule shared by every repository. Use when a file grows long, when splitting a file, or when reviewing file size.
---

# File Length Policy

The law covers every source file and test file, new or existing, in every
repository an agent works on.

## The Tiers

| Lines | Action |
|-------|--------|
| 0 to 300 | No action. |
| 301 to 500 | Note the length. Consider a split when the file holds more than one responsibility. |
| 501 to 1000 | The review asks for a cohesion check. Split the file when it mixes responsibilities. |
| over 1000 | A split is required. |

A file over 1000 lines may stay whole when cohesion clearly justifies it.
Record the reason in one sentence in the review or the commit message; an
undocumented exception does not count.

Count with `wc -l`: blank and comment lines count. Generated files, vendored
code, and data-list files (a permission list, a tool list) are exempt.

## The Split

Group the lines by responsibility and move one group at a time to a new file,
keeping the public behavior the same. Run the tests after each move.
