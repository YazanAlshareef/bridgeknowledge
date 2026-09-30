---
name: pr-gate
description: Take the current branch from "code written" to a merged-ready pull request the way AGENTS.md section 13 requires — full local gate, end-to-end suite, an independent fresh review, test-first fixes, then the PR and green CI. Run before opening or merging any PR.
disable-model-invocation: true
---

# PR gate

The merge gate in `AGENTS.md` section 13, as steps. Do them in order and
do not skip one because the change looks small: step 3 exists for exactly
those changes.

## 1. Local gate

```bash
pnpm verify:all
```

Format, lint, typecheck, unit tests, build, then the integration suite
against the local Postgres. Read the counts; a green exit with fewer tests
than last time means a file stopped being collected.

## 2. End-to-end

```bash
E2E_PORT=<a free port, e.g. 3190> \
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium \
pnpm test:e2e
```

Required if anything under `src/app/` or `src/components/` changed; CI runs
it separately and nothing else local catches a renamed heading. Use a new
port each run; do not `pkill` (it takes the shell with it).

## 3. Independent review

The author never reviews their own branch. Start a fresh subagent — the
`authz-reviewer` agent for anything touching access, links, sessions or
services; the `rtl-a11y-reviewer` agent for anything a person sees — and
give it the ACTUAL diff, not a summary:

```bash
git diff origin/main...HEAD -- . ':(exclude)drizzle/meta/*.json' > <scratchpad>/review.diff
```

Tell it to write findings to a file, confirm them with probes where it can,
and never modify tracked files.

## 4. Fix what it finds

- Critical and Important: a test that fails first, then the fix, then the
  whole suite again.
- Minor: fix if cheap, otherwise list in `docs/TASKS.md`.
- A decision that changes an earlier one gets a new `docs/DECISIONS.md`
  record, and the old record's status says "amended by".

## 5. Pull request

- Push to the working branch, open the PR against `main`.
- Body: what changed and why, the test plan with real counts, and anything
  NOT reviewed.
- Wait for CI. A red check is root-caused, never re-run in hope; a slow
  test gets an explicit timeout only with a comment saying why.
- Merge only when CI is green and the review left nothing Critical or
  Important open, and only if the person asked for merges.
