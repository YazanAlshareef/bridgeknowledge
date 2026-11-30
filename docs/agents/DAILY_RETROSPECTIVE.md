# Daily retrospective

Run at the end of each daily run. Copy the checklist into that day's entry in
`docs/IMPROVEMENT_LOG.md` (heading "Daily run YYYY-MM-DD") and answer each line
in one sentence. Source: the checklist in
`docs/design/AGENT_WORKFLOW_AUDIT.md` (on branch `origin/daily/workflow-audit`),
plan item A10.

Answer with facts you read, not feelings. A line you could not check says "not
checked" and why.

## The 10 lines

1. **Cost.** Today's `cost-state` change and the top three sub-agents by turns
   (usage report, plan item A9, when it exists). Over budget? Why?
2. **Idle turns.** How many lead turns only waited or acknowledged a duplicate
   notification?
3. **CI.** Any CI-starting push or re-run today? Each one justified by a cause
   you read, and by the CI minutes rule?
4. **Rework.** How many fix rounds per batch? A second round means a check that
   should be in a script.
5. **Walls.** Did any agent stop at a blocker the pre-flight (plan item A6, or
   the by-hand list in `.claude/skills/lead-orchestrator/SKILL.md`) would have
   shown?
6. **Slips.** Any wrong path, decision number or claim found in a prompt or a
   report? Correct it in the log.
7. **Honesty.** Does every "passed" in today's report name the command that was
   run?
8. **Rules.** `[skip ci]` on every push, no force, no secret, no self-review:
   checked with `git log`.
9. **Scratch.** Did two agents touch the same folder or file?
10. **One lesson.** Write it once, in the right template or script, not in
    tomorrow's prompt. Name the file you changed or "none".

Line 8 commands (read-only):

```bash
git log --since=midnight --format='%h %s' origin/daily/<branch>   # [skip ci] in each subject
git log --since=midnight --format='%h %an %s' --all | head -50    # who wrote what
```

Line 3 needs the CI minutes rule in force, as the lead stated it in the day's
prompt. Until 1 December 2026 the rule was: no CI-starting push, `[skip ci]` on
every commit. After that the lead chooses a daily cap, never above 3
CI-starting pushes a day, lowers it to fit the month (going higher needs the
owner's yes), and only pushes after a green local `pnpm verify:all`. The allowance is only about 50 full CI runs a
month, so three a day is too high on average (see
`docs/agents/PROMPT_TEMPLATES.md`, "CI minutes rule"). The rule is recorded in
`docs/IMPROVEMENT_LOG.md`, "Daily run 2026-11-25" (on branch
`origin/daily/log-2026-11-21`).

## Owner-decision queue

Open questions only the owner can answer live in `docs/OWNER_DECISIONS.md`. At
the start of each daily run the lead reads it and lists every item past its
review date. At the end, add new questions and update status.

Rules for the queue:

- One question per entry, in plain English, answerable with yes or no, or a
  choice of two.
- Always give a recommended answer and say why in one sentence.
- Never put a secret, token, password or private personal data in an entry.
- The queue tracks open questions. When the owner answers, set status to
  `decided`, and record the decision as a **new** record in `docs/DECISIONS.md`
  (a new number, never an edit to an old record). Put that record's number in
  the entry.
- Never act on an item before it is decided. Never decide it for the owner.
- A panel result gives the owner ONE decision point
  (`.claude/skills/lead-orchestrator/SKILL.md`). That decision is one entry.

### Template for a new entry

Add it to `docs/OWNER_DECISIONS.md` under the right heading, and fill it in:

```text
### OD-<next number> <Short title>

- **Raised:** <YYYY-MM-DD>. **Review by:** <YYYY-MM-DD>. **Status:** open.
- **Question:** <plain English, one or two sentences, answerable yes or no or by a choice of two>
- **Recommended answer:** <what the team would choose, and why, in one or two sentences>
- **Source:** <file and heading, or audit item, so the owner can look>
```

Field guide:

| Field              | Rule                                                            |
| ------------------ | --------------------------------------------------------------- |
| ID                 | `OD-` and the next number. Never reuse a number.                |
| Raised             | The day the question was first written down.                    |
| Question           | One sentence a non-engineer can answer. No jargon, no codes.    |
| Recommended answer | What the team would choose, with the reason. Mark guesses.      |
| Review by          | A date. Usually 7 days; 2 days when waiting costs money.        |
| Status             | `open`, `decided` (add the D-number), `dropped` (add why).      |
| Source             | The file and heading, or the audit item, so the owner can look. |

### Day-start check (the lead)

```bash
grep -n 'Status:\*\* open' docs/OWNER_DECISIONS.md   # every open entry
date +%F                                       # compare with each "Review by"
```

List overdue entries in the first lines of the daily log entry, then continue
with the day's work. Do not stop work to chase an answer.
