---
name: project-log
description: Keep an append-only, dated project log that records the WHY behind work, so the next person (or AI session) can see what was tried, what failed and what was decided. Use when starting a work session, finishing a meaningful step, hitting a surprising bug, or when asked to "log", "record" or "note" what happened. In this repo the log is handoff/LOG.md.
---

# Project log

Method adapted from the research-project log in `infotroph/Prairie_seq`
(`project-log.md`; ideas only, none of its text is copied). In this repo the
log is **`handoff/LOG.md`**; follow its existing format, and keep decisions in
`handoff/DECISIONS.md` / `docs/DECISIONS.md`.

## Rules

1. **Append-only.** Add new entries at the end. Never rewrite history.
2. **Corrections are inserted, not overwritten.** If an earlier entry is wrong
   enough to matter, insert a dated correction directly after it and leave the
   original text in place.
3. **Every entry starts with the date and the author** (for an AI session, the
   tool and session, e.g. `2026-10-10, Claude Code`).
4. **Write the why.** The what and how live in code, commits and docs. The log
   is the first place to look when someone asks "why did we do it this way?"
   Record the options you rejected and what surprised you.
5. **Log as you work.** Do not promise to fill details in later.
6. **Name the real state.** What ran, what passed, what you did not check.
   Never record a result you did not observe.
7. **Unresolved questions are entries too.** Write them down with who needs to
   answer.

## Entry shape

```
## 2026-10-10, Claude Code: <short title>
What changed and why (the reasoning, not a diff).
Tried and rejected: <option> because <reason>.
Verified: <command> -> <actual result>. Not verified: <thing>.
Open: <question> (needs <person>).
```
