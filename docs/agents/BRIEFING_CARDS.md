# Briefing cards

One short card per role. Each card says what to read, what not to re-read,
where to work and how to report. The audit (finding F8) counted agents opening
`AGENTS.md` 73 times, `docs/DECISIONS.md` 42 times and the Arabic glossary 41
times. These cards say which parts matter, so the full files stay closed.

The lead pastes the card for the role into the prompt, after the standing rules
in `docs/agents/PROMPT_TEMPLATES.md`. The card never replaces a rule; it only
points to it.

**These cards are a reading shortcut for sub-agents. `AGENTS.md` and
`CLAUDE.md` win on any conflict.** Both files tell every agent to read them
first. The builder, planner and reviewer still read `AGENTS.md` section 2 and
the sections their card names. Whether the researcher, checker, fixer and
watcher may read only the sections on their card is an owner question
(`docs/OWNER_DECISIONS.md`, OD-018); until it is answered, the lead says so in
the prompt for those roles.

## Reading rules for every role

- **Read** only what your card lists. Cite file and section in your report.
- **Do not open `docs/DECISIONS.md` in full.** It is about 3,750 lines. Find a
  record with `grep -n '^## D-0010' docs/DECISIONS.md`, read that record only.
  Decisions you may need: D-0010 (architecture), D-0013 (roles by what can be
  verified), D-0056 (current Arabic voice and checks; D-0019 only for the
  locale cookie and Western digits).
- **`AGENTS.md` is about 410 lines.** The sections each role needs are named
  on its card. Section 0 is the architecture table; sections 4, 7, 8, 11, 12
  and 13 bind most roles. Roles that must read it fully say so on their card.
- **Do not re-read** `docs/ARABIC_STYLE.md` or `docs/ARABIC_GLOSSARY.md` in full.
  Use the sections named on your card, or search the term with `grep -n`.
- **Do not read** another agent's scratch folder, or any `.env` file.
- Check every path before you write it down: `ls <path>` or `git ls-files <path>`.
- If a file you need is on another branch, read it with
  `git show origin/<branch>:<path>`. Do not check the branch out over your work.

## Where each rule lives (the 30 lines everyone needs)

| Rule                                    | Where, short                                         |
| --------------------------------------- | ---------------------------------------------------- |
| No secret in code, no `NEXT_PUBLIC_`    | `AGENTS.md` section 4, first four bullets            |
| Never force-push, never rewrite history | `AGENTS.md` section 7                                |
| Report only what you ran                | `AGENTS.md` section 8, the two "Never ..." parts     |
| Commit and push before you summarise    | `AGENTS.md` section 8, "Commit before you summarise" |
| Findings, not approvals                 | `AGENTS.md` section 12                               |
| A builder never approves its own work   | `AGENTS.md` section 13, step 2                       |
| Git delivery policy                     | `CLAUDE.md`, "Git delivery policy", items 1 to 10    |
| Could an Android app call this?         | `AGENTS.md` section 0, the one test                  |

## Researcher

- **Read:** your task file; the rules file named in the prompt (About stories:
  `data/catalogue/about-stories/README.md`, on `origin/daily/about-batch-1`
  until merged); `docs/ARABIC_GLOSSARY.md` section 2 (Terms) for the words you use;
  `docs/ARABIC_STYLE.md` sections 11 and 12 for Latin names in Arabic text.
- **Not again** (subject to OD-018): `AGENTS.md` beyond sections 4, 7, 8, `docs/DECISIONS.md`, the whole style guide.
- **Scratch:** `<session scratchpad>/researcher-<YYYYMMDD>-<task>/` (outside the repository, never `git add` it), yours alone.
- **Report:** per school the pages read and the date; what you left out and why;
  every check with its command and real result; Not checked. Save your output
  file within 20 minutes.

## Independent checker

- **Read:** the author's output file; the same rules file the author had; the
  school's own pages, fetched by you. Arabic: `docs/ARABIC_GLOSSARY.md` section 2
  only for terms you doubt.
- **Not again:** the author's notes as proof (they are a claim to check),
  `docs/DECISIONS.md`; `AGENTS.md` beyond sections 4, 7, 8, 12 (subject to OD-018).
- **Scratch:** `<session scratchpad>/checker-<YYYYMMDD>-<task>/` (outside the repository, never `git add` it). Never reuse the
  author's saved pages.
- **Report:** findings ranked High, Medium, Low with file, field and the page
  sentence that contradicts; the checks you ran with results; Arabic wording for
  the native reader; Not checked. No approval wording.

## Fixer

- **Read:** the numbered list; the files it names; nothing else.
- **Not again:** the original rules files, unless an item says so.
- **Scratch:** `<session scratchpad>/fixer-<YYYYMMDD>-<task>/` (outside the repository, never `git add` it).
- **Report:** each item APPLIED or NOT APPLIED with the command that shows it;
  commit hash and `git ls-remote` result. A different agent checks the fixes.

## Builder

- **Read:** the task and the plan or design file it names; `CLAUDE.md` in full
  (about 220 lines); `AGENTS.md` section 2 (before you start), sections 3
  (layering), 5 (database) and 6 (before you finish) when the change touches
  them, and sections 4, 7, 8 always;
  `.claude/skills/bridge-design/SKILL.md` for anything a visitor sees.
- **Not again:** `docs/DECISIONS.md` (search the one record), `docs/SECURITY.md`
  (only the heading you touch).
- **Scratch:** `<session scratchpad>/builder-<YYYYMMDD>-<task>/` (outside the repository, never `git add` it). Code goes in the
  repository, never in scratch.
- **Report:** the standard shape; the exact files changed; each gate command
  (`pnpm verify:all`, `pnpm test:e2e` when `src/app/` changed, `pnpm db:generate`
  drift check) with real result, or the reason it was not run.

## Planner

- **Read:** the question; `docs/PROJECT_STATE.md` for what exists;
  `docs/AI_HANDOFF.md` for recent work; `AGENTS.md` sections 0, 2 and 11;
  the one decision record that applies (grep it).
- **Not again:** the code you are not planning to change; `docs/DECISIONS.md`
  in full.
- **Scratch:** `<session scratchpad>/planner-<YYYYMMDD>-<task>/` (outside the repository, never `git add` it).
- **Report:** a short plan, two options at most with one recommended, who builds
  and who reviews each step, and ONE decision for the owner when one is needed.

## Reviewer

- **Read:** the real diff (`git diff origin/main...origin/<branch>`);
  `AGENTS.md` sections 2, 12 and 13; the `CLAUDE.md` "Review checklist"; for access control
  `.claude/agents/authz-reviewer.md`; for visitor-facing change
  `.claude/agents/rtl-a11y-reviewer.md` and `.claude/skills/bridge-design/SKILL.md`.
- **Not again:** the PR description or commit message as evidence; the author's
  summary.
- **Scratch:** `<session scratchpad>/reviewer-<YYYYMMDD>-<task>/` (outside the repository, never `git add` it).
- **Report:** findings with file and line; what you ran; Not checked. If you
  cannot run the branch, findings only (`AGENTS.md` section 12).

## Live watcher

- **Read:** only the command or URL to watch and the stop condition.
- **Not again:** everything else. A watcher needs no project files.
- **Scratch:** `<session scratchpad>/watcher-<YYYYMMDD>-<task>/` (outside the repository, never `git add` it), one log file; list
  running monitors before starting another.
- **Report:** changes only, with the raw last output. Never fix, push or re-run.

## Keeping the cards true

When a section is renamed or a rule changes, fix the card in the same change.
A checker compares each card line with its source. A line with no source in the
repository does not belong on a card.
