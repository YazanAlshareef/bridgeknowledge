# Role map: roles, agent types and models

Which agent type and which model to use for each job. Plan item A7 of
`docs/design/AGENT_WORKFLOW_AUDIT.md` (on branch `origin/daily/workflow-audit`).

**Status of the model column: a recommendation, not a decision.** The audit
proposes it as item B3, which needs the owner's answer (`docs/OWNER_DECISIONS.md`,
OD-003). Until the owner answers, the lead may follow it but must not present it
as a rule. Nothing here changes `AGENTS.md` section 11 (who does what).

## The one rule about models

- **Sonnet for everything that writes or judges.** Haiku only for
  fetch-and-save, watchers and log updates. Opus only when the lead asks for a
  risky plan. This is the proposal in `docs/OWNER_DECISIONS.md`, OD-003.
- **Mechanical jobs may use a cheaper model.** Fetching a page and saving its
  text, running a script, updating a log, watching a run, listing photo
  candidates.
- **Anything factual uses a stronger model: school facts, prices, dates,
  accreditation wording, Arabic.** Writing it and judging it are both factual
  jobs.
- **Anything factual always gets an independent checker** that did not write it
  and fetched its own copy of the source. A cheaper model never replaces the
  checker.
- **Never a cheaper model to save a review.** The merge gate in `AGENTS.md`
  section 13 does not change with the model.

## Roles

| Role                  | What it does                                                                | Agent type (see below)                                               | Needs a shell | Model (recommended)                                    |
| --------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------- | ------------------------------------------------------ |
| Lead                  | Plans, spawns, reads reports, synthesises                                   | the main session                                                     | yes           | Sonnet                                                 |
| Planner               | Writes a plan, no code                                                      | general-purpose, or `backend-architect` for backend                  | no            | Sonnet (Opus only when the lead asks for a risky plan) |
| Builder (backend)     | Services, routes, schema, migrations                                        | `backend-developer`                                                  | yes           | Sonnet                                                 |
| Builder (interface)   | Pages, components, copy layout                                              | `frontend-developer`                                                 | yes           | Sonnet                                                 |
| Builder (docs, skill) | Documents and skills                                                        | general-purpose                                                      | yes           | Sonnet                                                 |
| Researcher            | Writes facts from the school's own pages                                    | general-purpose                                                      | yes           | Sonnet (facts)                                         |
| Page fetcher          | Only saves page text and hashes                                             | general-purpose, running a script (script not built yet; use `curl`) | yes           | Haiku (mechanical)                                     |
| Independent checker   | Re-fetches sources, finds what is wrong                                     | general-purpose                                                      | yes           | Sonnet, never lower for facts                          |
| Fixer                 | Applies a numbered list                                                     | general-purpose                                                      | yes           | Sonnet                                                 |
| Code reviewer         | Fetches the branch, diffs `origin/main...origin/<branch>`, reports findings | general-purpose (needs a shell)                                      | yes           | Sonnet                                                 |
| Access reviewer       | Who can read or change what                                                 | `authz-reviewer`                                                     | yes           | Sonnet                                                 |
| Interface reviewer    | Arabic, RTL, accessibility, tokens, in a real browser                       | `rtl-a11y-reviewer`                                                  | inherits      | Sonnet                                                 |
| Security reviewer     | Dependency, secret and config checks                                        | general-purpose with a shell (see F10 below)                         | yes           | Sonnet (Opus only when the lead asks for a risky plan) |
| Live watcher          | Watches one run or limit                                                    | general-purpose                                                      | yes           | Haiku                                                  |
| Process auditor       | Reads transcripts and history, reports                                      | general-purpose                                                      | yes           | Sonnet                                                 |

"Needs a shell" means the job has to run `git`, `pnpm`, `curl` or a script. The
column on agent types comes from the `tools:` line in each
`.claude/agents/*.md` file.

## Agent types in `.claude/agents/`

| Type                         | Tools line in the file                             | Shell? |
| ---------------------------- | -------------------------------------------------- | ------ |
| `authz-reviewer`             | Read, Grep, Glob, Bash                             | yes    |
| `backend-architect`          | Read, Grep, Glob                                   | no     |
| `backend-developer`          | Read, Write, Edit, Bash, Glob, Grep                | yes    |
| `code-reviewer`              | Read, Grep, Glob                                   | no     |
| `content-marketer`           | Read, Write, Edit, Glob, Grep, WebFetch, WebSearch | no     |
| `frontend-developer`         | Read, Write, Edit, Bash, Glob, Grep                | yes    |
| `nextjs-architecture-expert` | Read, Write, Edit, Bash, Grep, Glob                | yes    |
| `prompt-engineer`            | Read, Write, Edit, Bash, Glob, Grep, WebSearch     | yes    |
| `rtl-a11y-reviewer`          | no `tools:` line (inherits the session's tools)    | check  |
| `security-auditor`           | Read, Grep, Glob                                   | no     |
| `seo-specialist`             | Read, Grep, Glob, WebFetch, WebSearch              | no     |

Rules for choosing a type:

1. **Never give a job that must run code an agent type with no shell.** Audit
   finding F10: a security check on `security-auditor` could not run `git`,
   `pnpm` or `curl` and spent 78 turns comparing lockfiles by reading sibling
   worktrees. Use a general-purpose agent with a shell, or pass the diff in.
2. **Types without a shell are for reading a diff the lead hands them.** Say so
   in the prompt, and ask them to name every check they could not run.
3. **`WebFetch` summarises; it is not page text.** Do not use `content-marketer`
   or `seo-specialist` (or any `WebFetch` call) to collect school facts. Save the
   real page with `curl` or the page helper (`ls scripts/`).
4. **`code-reviewer` has no shell.** Use it only on a diff the lead pastes into
   the prompt, and label that review "findings only, does not satisfy
   `AGENTS.md` section 13 step 2". The step 2 review reads the real remote diff
   (`git fetch`, then `git diff origin/main...origin/<branch>`), which needs a
   shell: use a general-purpose agent.
5. **`rtl-a11y-reviewer` and `authz-reviewer` review; they do not build.** They
   did not write the change, which is what makes them independent.
6. **Check every file path in a prompt with `test -e` before sending.** Audit
   finding F9: a checker prompt named `docs/catalogue/ARABIC_GLOSSARY.md` (the
   real file is `docs/ARABIC_GLOSSARY.md`) and "AGENTS.md section 10" for Arabic
   rules (section 10 is Design; Arabic rules are in `docs/ARABIC_STYLE.md`).

## Cost note (from the audit, 15 to 30 November 2026)

- The session cost counter read **$640.87**: **$630.50 Sonnet**, $9.92 Opus,
  $0.45 Haiku. The mix is a fact; the split by sub-agent in dollars is not
  known, because the transcripts carry tokens, not prices.
- Most of the cost was not sub-agent work. One lead session lived for over two
  weeks and re-read about **470,000 tokens** of its own history on every turn.
  That is why the biggest savings (a fresh lead session per run, no idle turns)
  need the owner (`docs/OWNER_DECISIONS.md`, OD-001 and OD-002).
- Long Sonnet research was mostly mechanical: batch 6 researcher 207 turns and
  35 M cache-read tokens, batch 4 researcher 194 turns and 32 M, batch 6
  checker 146 turns and 18 M. A script for the repeated checks and a page helper
  remove most of those turns; they do not remove the checker.
- Haiku jobs (the log update, the photo search) finished without rework. Haiku
  checkers on 16 November did too, except one IMP-003 retry, but checking is
  judging, so this map does not use Haiku for it. None of this is evidence
  for facts or Arabic.
- **No saving is claimed from routing models.** Haiku was $0.45 and Opus $9.92
  of the $640.87. The real cost is the long lead session (OD-001).
- A turn budget in every prompt (for example 80 turns for a researcher, 40 for
  a checker, then stop and report) is audit item B7 and is an owner question
  (OD-007). Until it is answered, the lead may still write a budget into a prompt.

## What this map does not do

It does not allow a builder to review its own work, a cheaper model to replace
an independent checker, a push that breaks the CI minutes rule in force, or a merge
without the gate in `AGENTS.md` section 13.
