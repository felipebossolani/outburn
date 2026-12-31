# Token usage

What it took to build Outburn with Claude Code, from the first prompt to the
finished videos.

| Date | Model | Input | Output | Cache creation | Cache read | Total | Estimated cost |
|---|---|---|---|---|---|---|---|
| 2026-12-31 | claude-opus-5-6 | 158 | 233,528 | 687,355 | 13,232,566 | 14,153,607 | US$ 12.51 |

- Source: `ccusage claude daily --instances --json`, filtered to this project.
  It had no other worktrees.
- The cost is an estimate by ccusage from public prices, not an invoice.
- Measured on 2026-12-31, before this file was committed. It excludes
  everything after that point, such as this report and any later fix.
