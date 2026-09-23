# Testing

Last reviewed: 2026-09-23

## Current results

All figures below were produced by running the suites, not estimated.

| Suite            | Command                 | Result                                                   |
| ---------------- | ----------------------- | -------------------------------------------------------- |
| Unit             | `pnpm test`             | **39 passed**, 3 files                                   |
| Integration      | `pnpm test:integration` | **8 passed**, against real Postgres 16                   |
| End-to-end       | `pnpm test:e2e`         | **3 passed**, real Chromium against the production build |
| Typecheck        | `pnpm typecheck`        | clean                                                    |
| Lint             | `pnpm lint`             | clean                                                    |
| Format           | `pnpm format:check`     | clean                                                    |
| Production build | `pnpm build`            | succeeds                                                 |

## Philosophy

**A feature is not complete because the page renders.**

Two rules this codebase actually follows:

1. **Assert the specific thing, not that nothing threw.** The integration
   suite matches the _named_ constraint that rejected a statement. A test that
   only checks "it threw" passes just as happily when the SQL has a typo.

2. **Test the refusals, not just the happy path.** Most authorisation tests
   here assert that someone is _denied_. An authorisation layer that allows the
   right people but also allows the wrong ones passes every happy-path test.

## Unit tests — `tests/unit/`, Vitest, no database

`application-status.test.ts` — the application state machine:

- every declared status is covered by the transition map
- no transition leaves a terminal status
- review cannot be skipped (`draft -> enrolled` is impossible)
- the full happy path is walkable
- a student cannot issue their own offer
- a school cannot accept an offer on the applicant's behalf
- an invalid transition is reported before a role problem

`authorization.test.ts` — the access predicates:

- a student cannot read another student
- **a parent with no active guardianship cannot read a student** — being a
  parent is not itself authorisation
- a school can read an application sent to it but can never edit the
  applicant's profile
- a school cannot read an application sent to a different school
- only the _assigned_ agent can read an application
- a system actor does not satisfy `requireUser`
- anonymous callers are refused everywhere

`env.test.ts` — environment validation:

- a non-Postgres `DATABASE_URL` is rejected
- a failure names the missing variable **without echoing its value**

## Integration tests — `tests/integration/`, requires Postgres

These prove the _database_ refuses bad data even if application code forgets to
check — the whole argument for D-0004.

- user email uniqueness is case-insensitive
- a user cannot be their own guardian
- a duplicate guardian/student pair is rejected
- a percentage discount over 100% is rejected
- a fixed discount with no currency is rejected
- a validity window ending before it starts is rejected
- promotion codes are case-insensitive
- an out-of-range school membership role is rejected

Run with a database available:

```bash
docker compose up -d
pnpm db:migrate
pnpm test:integration
```

Fixtures are cleaned both before and after, so an aborted run cannot wedge the
suite. Fixture users use `itest+*@example.test`; fixture geography uses country
code `zz`, which is permanently unassigned in ISO 3166-1 and so can never
collide with real data.

The suite runs files serially — they share one database and would otherwise
cross-talk.

## End-to-end tests — `tests/e2e/`, Playwright

Runs against the **production build**, not the dev server, so it exercises what
actually ships.

- the homepage renders its heading and all nine journey stages
- the homepage states plainly that the platform is not a government authority
  (a compliance requirement, so it is tested, not trusted)
- `GET /api/v1/health` reports the database as reachable

```bash
pnpm test:e2e:install   # once
pnpm test:e2e
```

If the environment already has a Chromium that does not match this Playwright
version, point at it instead of downloading:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/chromium pnpm test:e2e
```

## Required end-to-end journey — not yet possible

The brief requires one complete automated happy path:

```
student registration → login → browse schools → open school
→ submit application → view application status
```

**This cannot be written yet.** It is blocked on authentication (D-0006). It is
the acceptance criterion for the next phase of work, and it is tracked in
`docs/TASKS.md`.

## Security tests — not built

Needed once authentication lands:

- privilege escalation attempts for every role pair
- direct object reference: can user A fetch user B's application by ID?
- document access: does a signed URL leak across users?
- rate limit enforcement
- session fixation and revocation

## Test data rules

- **Never use real personal information in tests.** Use `example.test`
  addresses and obviously-invented names.
- Seeded schools and prices are invented for development. They are not real
  businesses and the figures are not real quotes.
- Fixtures must clean up after themselves and tolerate a previous failed run.

## CI

`.github/workflows/ci.yml` runs four jobs on every push and pull request:

| Job        | Does                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| `static`   | format, lint, typecheck, unit tests                                                                              |
| `database` | applies migrations, **fails if the schema changed without a committed migration**, seeds, runs integration tests |
| `e2e`      | builds, serves, runs Playwright; uploads the report on failure                                                   |
| `secrets`  | fails if any `.env` file becomes tracked in git                                                                  |

The schema-drift check is worth calling out: it regenerates migrations and
fails if the result differs from what was committed. That closes the most
likely database mistake — editing the schema and forgetting the migration.

All four jobs passed on their first real execution — see
[run #1](https://github.com/YazanAlshareef/bridgeknowledge/actions/runs/35802062286). The end-to-end job installs Chromium from scratch and both
database jobs use a Postgres 16 service container, so CI does not depend on
anything preinstalled on the runner.
