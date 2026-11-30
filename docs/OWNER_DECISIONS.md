# Owner decisions

Open questions that only the owner can answer. The lead reads this file at the
start of each daily run and lists every entry past its review date. Questions
are in plain English. Each has a recommended answer; it is a recommendation,
not a decision. No agent acts on an entry until its status is `decided`.

How it works, and the template for a new entry:
`docs/agents/DAILY_RETROSPECTIVE.md`. When the owner answers, set the status to
`decided` and record the decision as a **new** record in `docs/DECISIONS.md`
(its own number; old records are never edited). This file never holds a secret.

Seeded on 2026-11-30 from two places:

- the audit's part B, items B1 to B7
  (`docs/design/AGENT_WORKFLOW_AUDIT.md` on branch `origin/daily/workflow-audit`);
- the open "owner" items in `docs/IMPROVEMENT_LOG.md` (the version on `main`,
  and the later daily entries on branch `origin/daily/log-2026-11-21`).

## Answer these first

1. **OD-001** Start a fresh lead session every day (the biggest cost).
2. **OD-002** Stop the hook that forces a reply while background agents run.
3. **OD-008** Ask the lawyer whether we may say an accreditation was checked.
4. **OD-013** Decide whether open-licence school photos may be used at all.
5. **OD-018** Let research and check agents read only the rules on their card.

## Workflow and cost (audit part B)

### OD-001 Fresh lead session each day

- **Raised:** 2026-11-30. **Review by:** 2026-12-02. **Status:** open.
- **Question:** Should each daily run start a fresh lead session, instead of one
  session that lives for weeks? This reverses your choice on 21 November,
  "Reuse one session".
- **Recommended answer:** Yes. The long session re-read about 470,000 tokens on
  every turn and drove most of the $640.87. Hand over through
  `docs/IMPROVEMENT_LOG.md` and `handoff/HANDOFF.md`.
- **Source:** audit B1, finding F1.

### OD-002 The hook that forces a reply

- **Raised:** 2026-11-30. **Review by:** 2026-12-02. **Status:** open.
- **Question:** Should the hook that forces a reply (the completion hook in your
  Claude setup) be switched off for sessions that run background agents?
- **Recommended answer:** Yes, for those sessions only. The hook protects you
  from a session that stops before it has said its work is finished, so it
  stays on for sessions without background agents. With agents running it
  forced 248 turns that did no work. Count blocked turns in the next daily run
  (target 5 or fewer).
- **Source:** audit B2, finding F2.

### OD-003 Which model does which job

- **Raised:** 2026-11-30. **Review by:** 2026-12-07. **Status:** open.
- **Question:** May the team use this rule: Sonnet for everything that writes
  or judges; Haiku only for fetch-and-save, watchers and log updates; Opus only
  when the lead asks for a risky plan? (Haiku is the cheapest model, Opus the
  most expensive.)
- **Recommended answer:** Yes, and record it as a decision. Anything factual
  (school facts, prices, Arabic) never uses Haiku and always gets an
  independent checker. No saving is claimed: Haiku was $0.45 and Opus $9.92 of
  $640.87. The real cost is OD-001. See `docs/agents/ROLE_MAP.md`.
- **Source:** audit B3, finding F17.

### OD-004 Make the About-story check script mandatory

- **Raised:** 2026-11-30. **Review by:** 2026-12-07. **Status:** open.
- **Question:** Once the About-story check script exists, should its output be
  required before a batch goes to a checker?
- **Recommended answer:** Yes. It adds a gate and removes none. A batch that
  fails the script is fixed first. The script (plan item A1) has to be built
  and reviewed before this applies.
- **Source:** audit B4, finding F5.

### OD-005 Read why CI failed before re-running it

- **Raised:** 2026-11-30. **Review by:** 2026-12-07. **Status:** open.
- **Question:** Should `CLAUDE.md` say: before any CI re-run, read why the job
  failed, and never push a change just to test CI?
- **Recommended answer:** Yes. CI was re-run 13 times before anyone read that
  the cause was a $0 Actions budget. This fits the CI minutes rule and weakens
  nothing.
- **Source:** audit B5, finding F4.

### OD-006 One branch for all About stories

- **Raised:** 2026-11-30. **Review by:** 2026-12-07. **Status:** open.
- **Question:** Should the six About-story branches be combined on one
  integration branch, with one reviewed pull request after 1 December?
- **Recommended answer:** Yes. Keep the six old branches until that pull
  request is merged. Today the rules README exists on batch 1 only.
- **Source:** audit B6, finding F14.

### OD-007 A turn budget in every prompt

- **Raised:** 2026-11-30. **Review by:** 2026-12-07. **Status:** open.
- **Question:** Should every sub-agent prompt carry a turn budget, with a stop
  and report at the limit?
- **Recommended answer:** Yes. For About stories, start at 120 turns per batch and
  measure for three runs, then adjust. (About 15 turns per school is a target
  once the check script exists.) One researcher ran to 207 turns.
- **Source:** audit B7, finding F17.

### OD-018 Reading rules for sub-agents

- **Raised:** 2026-11-30. **Review by:** 2026-12-07. **Status:** open.
- **Question:** May research and check agents read only the sections of
  `AGENTS.md` named on their briefing card, instead of the whole file? Both
  `AGENTS.md` and `CLAUDE.md` currently say to read them first.
- **Recommended answer:** Yes for researcher, checker, fixer and watcher. No
  for builder, planner and reviewer: they read `AGENTS.md` section 2 and the
  sections their card names. See `docs/agents/BRIEFING_CARDS.md`.
- **Source:** audit finding F8, plan item A5.

## Catalogue, content and product (improvement log)

### OD-008 Accreditation wording

- **Raised:** 2026-11-16. **Review by:** 2026-12-07. **Status:** open.
- **Question:** May Bridge Knowledge say it checked a school's accreditation
  against the issuing body's register, when the Terms and footer still say "we
  do not verify them"?
- **Recommended answer:** Ask the lawyer first. Until the lawyer answers, do not
  merge the parked school-page branch and do not change the Terms. Then apply
  one agreed sentence in every place.
- **Source:** `docs/IMPROVEMENT_LOG.md`, Cycle 2 ("Decision needed"), IMP-021.

### OD-009 Delete four unused functions

- **Raised:** 2026-11-16. **Review by:** 2026-12-14. **Status:** open.
- **Question:** May the team delete four exported functions that nothing calls
  (two are security helpers)?
- **Recommended answer:** Yes, in one small reviewed pull request, after first
  confirming that no route should be calling the unused authorisation check
  (`assertCanAccessApplication`). If one should, that is a bug to fix, not a
  deletion. Re-run the search for callers first.
- **Source:** `docs/IMPROVEMENT_LOG.md`, IMP-001.

### OD-010 Automatic dependency updates

- **Raised:** 2026-11-16. **Review by:** 2026-12-14. **Status:** open.
- **Question:** Should the repository turn on automatic dependency update pull
  requests?
- **Recommended answer:** Yes, weekly and grouped, never auto-merged. Start
  after 1 December, because each update pull request starts CI and uses Actions
  minutes.
- **Source:** `docs/IMPROVEMENT_LOG.md`, IMP-004.

### OD-011 Price range on a school card versus the price filter

- **Raised:** 2026-11-16. **Review by:** 2026-12-14. **Status:** open.
- **Question:** Should the price range on a school card and the price filter
  use the same top figure? D-0069 (status Proposed) says the card's range runs
  from the cheapest to the dearest weekly rate on the course's price ladder,
  the weekly rate that falls on longer stays. D-0068's "up to" also counts the
  list price, and it drives the price filter. So a card and the filter can
  disagree.
- **Recommended answer:** Yes, make them match, using D-0068's "up to" as the
  one definition. You are choosing whether they should match. Before you
  answer, the lead will list the schools where the list price is above the
  ladder's top rate, so you can see how many cards are affected.
- **Source:** `docs/IMPROVEMENT_LOG.md`, IMP-017.

### OD-012 CI and moderate security advisories

- **Raised:** 2026-11-16. **Review by:** 2026-12-14. **Status:** open.
- **Question:** Should CI fail on moderate security advisories, not only high
  ones?
- **Recommended answer:** Yes, once a local check shows the current result is
  clean. If not, fix or accept each advisory first, so CI does not turn red for
  a known reason.
- **Source:** `docs/IMPROVEMENT_LOG.md`, IMP-023.

### OD-013 Open-licence school photos

- **Raised:** 2026-11-27. **Review by:** 2026-12-07. **Status:** open.
- **Question:** May the site use open-licence photographs of a school's own
  building (for example CC BY-SA), with licence, author and source page
  recorded?
- **Recommended answer:** Yes, under conditions: a new record in
  `docs/DECISIONS.md`; a small schema addition for author, licence link and
  source page; the lawyer confirms the CC BY-SA duties; a person confirms the
  photo shows the school; and a person checks the Commons file history, because
  an uploader named after the school may not be the rights holder. No photo is
  loaded before then.
- **Source:** `docs/IMPROVEMENT_LOG.md` on `origin/daily/log-2026-11-21`,
  "Daily run 2026-11-27", IMP-026.

### OD-014 Photo-permission emails to schools

- **Raised:** 2026-11-26. **Review by:** 2026-12-07. **Status:** open.
- **Question:** Do you approve the wording of photo-permission emails to
  schools, which you would send from your own address?
- **Recommended answer:** Yes, after you read the draft. Agents send nothing.
  Keep each request short, name the photo and the use, and record any written
  reply.
- **Source:** `docs/IMPROVEMENT_LOG.md` on `origin/daily/log-2026-11-21`,
  "Daily run 2026-11-26".

### OD-015 Griffith English Language Institute

- **Raised:** 2026-11-28. **Review by:** 2026-12-07. **Status:** open.
- **Question:** Griffith English Language Institute is now run by Navitas
  English. Keep it listed in the category "university pathway language
  centre", and which website is the main one?
- **Recommended answer:** Keep it listed. Record the legal entity and its
  Australian course registration number (CRICOS) from its own pages, and use
  the website its own pages point to. Decide the category after reading its
  pages again.
- **Source:** `docs/IMPROVEMENT_LOG.md` on `origin/daily/log-2026-11-21`,
  "Daily run 2026-11-28".

### OD-016 Schools without an About story

- **Raised:** 2026-11-30. **Review by:** 2026-12-14. **Status:** open.
- **Question:** Of the 49 live schools, 29 have a drafted About story. About 41%
  (20 schools) have none. Should those get a story, and how?
- **Recommended answer:** Three groups.
  1. Schools skipped for access, not content (for example Mount Maunganui
     Language Centre, which blocks scripts, and Impact English College, which
     reserves rights against AI use): no story, by the research rules. The lead
     has not checked that both are among the 20.
  2. Extra campuses: the campus page links to the main school's story and gets
     its own text only from its own pages.
  3. Pathway entries: a story only if the entry has its own page body to write
     from.

  Say so in the log, so the gap is not a surprise.

- **Source:** `docs/IMPROVEMENT_LOG.md` on `origin/daily/log-2026-11-21`,
  "Daily run 2026-11-26" and "Daily run 2026-11-30".

### OD-017 Support contact

- **Raised:** 2026-11-21. **Review by:** 2026-12-14. **Status:** open.
- **Question:** Which support contact should visitors see on every page (for
  example WhatsApp or email)?
- **Recommended answer:** Choose one channel that a person will answer within a
  stated time. Email first; add WhatsApp only when someone owns it. No contact
  is invented in the meantime.
- **Source:** `docs/IMPROVEMENT_LOG.md` on `origin/daily/log-2026-11-21`, "Gap
  list", G6.

## Also open, not seeded as entries

The Arabic style guide has its own list of questions for the owner and the
lawyer: `docs/ARABIC_STYLE.md`, section 16. Native-reader sign-off of the
Arabic is a blocker in `docs/TASKS.md`, not a yes/no question. Add an entry
here when one of those needs the owner's answer in a daily run.
