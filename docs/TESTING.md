# Testing

Last reviewed: 2026-10-07 (W10)

## Current results

Produced by running the suites on `claude/lucid-pascal-j9leqv` at `79d5fbb`
(2026-10-11), not estimated. The counts move with every change; the commands are the truth.

| Suite            | Command                 | Result                                                                                 |
| ---------------- | ----------------------- | -------------------------------------------------------------------------------------- |
| Unit             | `pnpm test`             | **1420 passed** (53 files)                                                             |
| Integration      | `pnpm test:integration` | **385 passed** (27 files), real Postgres 16                                            |
| End-to-end       | `pnpm test:e2e`         | **447 of 448 passed** in one full run, real Chromium, the production build (see below) |
| Typecheck        | `pnpm typecheck`        | clean                                                                                  |
| Lint             | `pnpm lint`             | clean                                                                                  |
| Format           | `pnpm format:check`     | clean                                                                                  |
| Production build | `pnpm build`            | succeeds                                                                               |

One end-to-end failure in the last full run: `a11y.spec.ts` "a course page, and its
apply sheet open [en]". It measures the contrast of text by screenshot and flagged
an `aria-hidden` middot separator at 1.00:1 (a measurement, not a real failure).
It passed twice when run alone and passed in the run before. The run before that
had a different one-off (`schools.spec.ts`, a catalogue-count heading read from
the API a moment earlier, likely while another spec added fixture schools). If
either fails again, rerun it alone before changing anything.

`pnpm verify` is format, lint, typecheck, unit and build, with no database;
`pnpm verify:all` adds the integration suite and is what to run before pushing.
**`pnpm verify:all` needs a migrated database**: run `pnpm db:migrate` (and
`pnpm db:seed`) against `DATABASE_URL` first, or every integration file fails on
a missing table. `pnpm test:e2e` is separate and takes about 13 to 16 minutes;
run it whenever anything under `src/app/` or `src/components/` changed.

## Philosophy

**A feature is not complete because the page renders.**

Two rules this codebase actually follows:

1. **Assert the specific thing, not that nothing threw.** The integration
   suite matches the _named_ constraint that rejected a statement. A test that
   only checks "it threw" passes just as happily when the SQL has a typo.

2. **Test the refusals, not just the happy path.** Most authorisation tests
   here assert that someone is _denied_. An authorisation layer that allows the
   right people but also allows the wrong ones passes every happy-path test.

## Unit tests: `tests/unit/`, Vitest, no database

Written test-first where a defect could be pinned down. By area:

- **Rules and domain:** `application-status`, `authorization`, `quote` (integer
  arithmetic, every unit, overflow), `journey-progress`, `next-step` (the one
  next step on the dashboard), `search-filters` (URL to filters and back, major
  and minor units), `finder-url`, `course-page`, `format-money`, `numerals`,
  `arabic-count`, `locale`, `env`, `password`, `request-token`, `client-ip`,
  `http-responses` (including the 64 KiB body cap), `health-report`, `settle`,
  `proxy` (cross-site writes refused, a fresh CSP nonce per request),
  `security-log` (what a log line can and cannot contain), `legal-render` (the
  notices match the code: cookie names, no em dash, no claim the platform
  cannot back).
- **Render tests** (`*-render.test.tsx`, server markup with no browser): every
  primitive and overlay, the school card and page, the course apply card and
  header, compare, dashboard, application, journey, auth, consent, home, how it
  works, site shell and motion. They assert accessible names, both languages,
  the compliance statements (accreditation is "reported by the school"; banned
  claims are absent), no physical left or right, and that an unsafe photograph
  address is never loaded.
- **Design system guards:** `design-tokens-sync` (CSS equals `tokens.ts`),
  `design-tokens-contrast` (every declared pair, both themes, WCAG AA; the band,
  focus ring and control border), `design-tokens-parse`,
  `no-legacy-token-aliases` and `w7a-no-legacy-aliases` (removed token names),
  `motion-tokens` (no raw duration, easing or `transition-all`),
  `tailwind-sources`, `mask-reveal`, `view-transition`, `w9-a11y`.

## Integration tests: `tests/integration/`, needs Postgres

These prove the database and the services, not only the types: the named
constraint that rejected a statement, and who may see what.

- **Schema:** `schema-constraints` (email uniqueness, no self-guardianship,
  discount and window checks, school image checks), `prepare-database` (the
  deploy step: migrate, seed only a new database, advisory lock),
  `seed-placeholder-cleanup` (migration 0008), `health`.
- **Catalogue:** `school-search*` (contract, edge cases, enrichment, ordering,
  price lines and units), `search-page-contract`, `destinations`,
  `shortlist-compare`, `school-page-fixture`.
- **Applications and access:** `application-quote` (the stored figure equals the
  page's, each unit, KWD and JPY, and the 409 `quote_changed` answer),
  `application-access`, `application-scope` (the SQL scope equals
  `canAccessApplication` for fourteen actors at four points in time),
  `messaging`, `guardianship`, `agent-links`, `school-claims`.
- **Accounts:** `auth`, `rate-limit`, `preferences`.

Run with a database available:

```bash
docker compose up -d        # or any Postgres 15+ at DATABASE_URL
pnpm db:migrate
pnpm db:seed
pnpm test:integration
```

Fixtures are cleaned both before and after, so an aborted run cannot wedge the
suite. Fixture users use `itest+*@example.test`; fixture geography uses country
code `zz`, which is permanently unassigned in ISO 3166-1 and so can never
collide with real data. The suite runs files serially: they share one database.

## End-to-end tests: `tests/e2e/`, Playwright

Runs against the **production build** (`pnpm build && pnpm start`; the suite sets `SITE_ACCESS_GATE=off` for that server, because a production process is closed by default, D-0053), not the dev
server, so it exercises what actually ships. Specs by area: `homepage`,
`schools` (search, filters, URL state, pagination), `school-page` (school and
course pages, the quote, the apply card, bar and sheet, the tab strip),
`compare`, `how-it-works`, `auth`, `account-and-applications` (the whole loop),
`messaging`, `workspace` and `school-dashboard` (dashboard, queue, journey),
`family`, `agents` (agency sign-up closed, the pause message), `admin-claims`,
`admin-sign-in` (the administrator's two-step sign-in, EN/AR, 320/390/1440, axe),
`admin-bootstrap` (only with `E2E_BOOTSTRAP_TOKEN`, see the file), `native-api`
(bearer tokens),
`legal-and-discovery` (legal pages, the consent box, privacy requests, robots,
sitemap, noindex, preview image, canonical, HSTS and CSP headers, the health
response, a cross-site write), `shell`
(header, footer, menus, 404), `design-system` (primitives by keyboard),
`motion` (View Transitions, reduced motion, no JavaScript), `layout-shift` (a
throttled sweep from 320 to 440px), `a11y` (axe on every page and open state, in
both languages and both themes) and `a11y-behaviour` (target sizes, inert page,
focus return, toast announcer, forced colours).

```bash
pnpm test:e2e:install   # once
pnpm test:e2e           # default port 3100; set E2E_PORT to use another
```

Specs that need an administrator make one the way a person does: register,
`pnpm admin:promote`, then the real two-step sign-in (`tests/e2e/admin-helpers.ts`).
The server the suite starts is given an `ADMIN_2FA_KEY` of its own
(`playwright.config.ts`); a server you start yourself needs one too, or
administrator sign-in refuses by design.

Gotchas that cost time before: the session cookie is `Secure`, which
Playwright's `request` fixture does not send over `http`, so a spec that needs a
session calls the API with `fetch` inside the page; a stale build on the port
gives false failures, so rebuild or use a fresh `E2E_PORT`; if the sandbox's
Chromium differs from the pinned build, point at it:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium pnpm test:e2e
```

Two fixtures create extra schools for specs that need them: `pnpm e2e:pager
add|remove` (22 schools, for pagination) and `pnpm e2e:school-page add|remove`
(photographs, two currencies, eight courses, and a bare school). The specs add
and remove them themselves.

## Security tests

Administrator sign-in (D-0052): `tests/unit/admin-2fa.test.ts` (RFC 4226 and
6238 vectors, encryption, recovery codes), `tests/integration/admin-auth.test.ts`
(both steps, enrolment, bootstrap incl. a race, password change, session
lifetimes, rate limits), `admin-schema.test.ts` (the database refuses; names the
constraint), `auth-paths.test.ts` (every public door refuses an administrator like a wrong
password, and a paused agency plainly), `sign-in-hardening.test.ts` (no password
oracle, real dummy hash and timing), `admin-auth-routes.test.ts` (neutral 503, no
setting names), `admin-reset.test.ts`, `admin-route-guards.test.ts` (finds every
`src/app/api/v1/admin/**/route.ts` on disk: 401 anonymous, 403 for each other
role) and `tests/unit/admin-surface-static.test.ts` (every admin page calls
`requireAdminPage`; only `AuthService` and `AdminAuthService` write sessions).
`tests/unit/admin-auth-render.test.tsx` requires a `key` on every `<form>` in the
administrator screens (without it React reuses the DOM and the password lands in the
code field); `tests/e2e/admin-sign-in.spec.ts` checks that in a browser. The bootstrap
integration tests demote ALL administrators while they run: only run them on a
throwaway database.

Covered today: the authorisation predicates and their refusals (unit), the SQL
visibility scope against the predicate (integration), rate limits (sign-in
keyed on email and address, so a stranger cannot lock the owner out), session
revocation, bearer-token handling, the open-redirect guard (`safeReturnPath`),
the cross-site write guard and the CSP nonce (`proxy`), the registration
honeypot, privacy-request scoping and uniqueness (`data-requests`), and the
sitemap listing only searchable schools (`sitemap`).
Still not built (also in `docs/TASKS.md`): a privilege-escalation pass over every
`/api/v1` route and role pair, and document access (there are no documents yet).

## Test data rules

- **Never use real personal information in tests.** Use `example.test`
  addresses and obviously-invented names.
- Seeded schools and prices are invented for development. They are not real
  businesses and the figures are not real quotes.
- Fixtures must clean up after themselves and tolerate a previous failed run.

## CI

`.github/workflows/ci.yml` runs four jobs. To keep Actions minutes down, not
every job runs on every event:

- **Every push and every pull request:** format, lint, types, unit tests, and
  the secret check.
- **Pull requests (and `main`):** also migrations and integration tests.
- **Only a pull request into `main`, or a manual run:** end-to-end. A stacked
  pull request whose base is another branch does not run it, so run
  `pnpm test:e2e` locally before relying on one.
- A newer push cancels the older run on the same ref, every job has a timeout,
  and the Playwright browsers and Next.js build cache are cached.

| Job                              | Does                                                                                                             |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Format, lint, types, unit tests  | format, lint, typecheck, unit tests                                                                              |
| Migrations and integration tests | applies migrations, **fails if the schema changed without a committed migration**, seeds, runs integration tests |
| End-to-end                       | installs Chromium, migrates, seeds, builds, serves, runs Playwright; uploads the report on failure               |
| Secret hygiene                   | fails if any `.env` file becomes tracked in git                                                                  |

The schema-drift check regenerates migrations and fails if the result differs
from what was committed. Both database jobs use a Postgres 16 service
container, so CI does not depend on anything preinstalled on the runner. The
end-to-end job is the slow one (13 to 16 minutes, with three workers); a new
spec should be small, and one accessibility test has timed out there before.
