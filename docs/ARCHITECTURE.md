# Architecture

Last reviewed: 2026-10-07 (W10). Corrected 2026-11-15 against `main` at `e4b9b8e`
for the items listed in pull request #61 only; every other section keeps its
W10 review date.

## Canonical status

This document describes **the one canonical architecture**, ratified in
`docs/DECISIONS.md` D-0010. Canonical branch: `main`.

No competing architecture exists in this repository, and none may be
introduced. An agent who disagrees with a ruling should supersede D-0010 in a
pull request rather than build an alternative alongside it.

## Technology choices

| Layer                  | Choice                                 | Version           |
| ---------------------- | -------------------------------------- | ----------------- |
| Language               | TypeScript (strict)                    | 5.9               |
| Web framework          | Next.js, App Router                    | 16.4              |
| UI runtime             | React                                  | 19.2              |
| Styling                | Tailwind CSS v4, CSS custom properties | 4.3               |
| Database               | PostgreSQL                             | 16 (15+ required) |
| Data access            | Drizzle ORM + `postgres` driver        | 0.45 / 3.4        |
| Migrations             | drizzle-kit                            | 0.31              |
| Validation             | Zod                                    | 4.6               |
| Unit/integration tests | Vitest                                 | 5.0               |
| Browser tests          | Playwright                             | 1.63              |
| Package manager        | pnpm                                   | 10.33             |
| Runtime                | Node.js                                | 22                |

Authentication is first-party sessions on our own Postgres (D-0017, which
superseded the Better Auth plan in D-0011 and the deferral in D-0006). File
storage is **not chosen yet** (D-0007): the `documents` table holds metadata
and an opaque `storage_key`, and no upload path exists. Nothing in the
codebase depends on a particular storage provider.

## The constraint that shaped this design

The product brief requires that Android and iOS apps later reuse the same
backend and business logic.

The default Next.js idiom — business logic inside Server Components and Server
Actions — cannot satisfy that. Native apps cannot invoke a Server Action.
Building that way would mean rewriting the backend to ship mobile.

So the logic lives in a **framework-agnostic service layer**, exposed over a
**versioned HTTP API** that the web app and the future mobile apps both
consume. Next.js is a client of that layer, not the owner of it.

This is enforced by ESLint (`eslint.config.mjs`), not just documented:
`src/server/**` may not import `next`, `next/*`, `react`, `react-dom`, or any
UI module. Breaking it fails CI.

## Layering

```
┌─────────────────────────────────────────────────────────────┐
│ Clients                                                      │
│   Next.js web app (src/app)    Future: Android, iOS          │
└──────────────────────────┬──────────────────────────────────┘
                           │  HTTP, /api/v1/*
┌──────────────────────────▼──────────────────────────────────┐
│ src/app/api/v1/**   Transport adapter                        │
│   parse request -> build Actor -> call service -> map errors │
│   Thin. Contains no business rules.                          │
└──────────────────────────┬──────────────────────────────────┘
┌──────────────────────────▼──────────────────────────────────┐
│ src/server/   PORTABLE. No framework imports.                │
│                                                              │
│   services/   Business operations. First arg is always Actor.│
│   auth/       Actor type + authorisation predicates.         │
│   domain/     Enums, state machines, the quote. Pure, no I/O.│
│   db/         Drizzle schema + connection.                   │
│   http/       AppError -> status code. Only status-code file.│
└──────────────────────────┬──────────────────────────────────┘
┌──────────────────────────▼──────────────────────────────────┐
│ PostgreSQL — constraints enforce invariants independently    │
└─────────────────────────────────────────────────────────────┘
```

Server-rendered pages are a second client of the service layer. A page such as
`/schools` or `/dashboard` imports a service and calls it directly with the
`Actor` from `currentActor()`; only browser components (for example the apply
card, `CourseApply.tsx`) fetch `/api/v1`. Both paths reach the same services,
so the same rules apply to each.

### Why an `Actor` parameter instead of an ambient session

Every service takes an `Actor` as its first argument (`src/server/auth/context.ts`).
There is no global "current user" lookup.

Three reasons:

1. The same service works from an HTTP route, a background job, a seed script,
   or a future mobile endpoint, with no change.
2. Authorisation becomes a **type-level obligation**. You cannot call a service
   without deciding who is calling it.
3. Tests can construct any actor without mocking a framework.

`Actor` is one of:

- `{ kind: "anonymous" }`
- `{ kind: "user", userId, role, schoolIds, guardedStudentIds }`
- `{ kind: "system", reason }` — trusted internal callers only

`schoolIds` and `guardedStudentIds` are carried on the actor so that ownership
questions ("is this parent a verified guardian of this student?") are answered
without a second query inside every predicate.

A request becomes an `Actor` in exactly one place,
`AuthService.actorFromCarriers()` (cookie first, then bearer token, D-0029; an
administrator's session is accepted from the cookie only, D-0061). Pages reach it through `currentActor()`
(`src/lib/current-actor.ts`, which reads `next/headers`); nothing else parses
a credential.

## Frontend architecture

- App Router, React Server Components by default.
- Client components only where interactivity requires it.
- Design tokens are CSS custom properties in `src/app/globals.css`, surfaced to
  Tailwind via `@theme inline`. Components reference tokens
  (`bg-surface`, `text-ink-muted`), never raw hex values.
- Reusable primitives live in `src/components/ui/`.
- IBM Plex Sans and Plex Sans Arabic are self-hosted from the `@fontsource`
  files, declared in `globals.css` (D-0030, D-0035); the build does not depend
  on a network fetch.
- Colour is "Ink & Paper": one cobalt accent, warm paper, ink bands (D-0030 to
  D-0033). The legacy token aliases are gone (D-0032).
- A school's page (`/schools/[slug]`) lists courses and links each to its own
  page. The application is started on the course page,
  `/schools/[slug]/courses/[courseSlug]` (W6): a server component that reads
  `SchoolSearchService.getCourse`, answers `notFound()` (a real 404) for an
  unknown school, an unknown or unpublished course, or a slug that belongs to a
  different school, and mounts the client `CourseApply` (the sticky card from
  `lg`, a bar and a bottom sheet below it). Only the weeks, the accommodation
  and `apply=1` are carried through signing in, as query parameters
  (`weeks`, `accommodation`, `apply=1`; `courseApplyReturnPath`), and the page
  validates them against the course on the way back: weeks outside the
  course's limits and an accommodation that is not the school's are dropped.
  "Applying for" is NOT carried: after signing in it starts on its default
  (the visitor themselves, or an agent's first linked student), and a visitor
  who was signed out cannot have chosen one. Without JavaScript the sign-in
  link keeps the defaults it was drawn with, not what was typed.
- Arabic and right-to-left (D-0019): the root layout sets `<html lang dir>`
  from a `bk_locale` cookie. Translated pages take a `locale` prop and keep
  copy in a typed `Record<Locale, …>`; a page not yet translated would mark its
  own `<main lang="en" dir="ltr">` (none is left). The language toggle is a form
  POST to `/api/v1/preferences/locale`, so it works without JavaScript.
- **Pages** (all server-rendered and dynamic): `/`, `/schools`,
  `/schools/[slug]`, the course page above, `/compare`, `/how-it-works`,
  `/dashboard`, `/school`, `/applications/[id]`, `/login`, `/register`,
  `/account/privacy`, `/advisor`, `/complaints`, `/support`, `/visa`,
  `/cookies`, `/privacy`, `/terms`, `/photo-credits`, the administrator pages
  under `/admin` (`login`, `bootstrap`, `claims`, `agents`, `runtime`,
  `blockers`, `support`, `complaints`, `knowledge`, `pricing`, `marketing`,
  `student-care`, `admissions`), `/dev/design-system` (404 on every Vercel deployment; served locally and by the e2e server), and
  designed `not-found`, `error` and `global-error`. Search state lives in the URL
  (`search-filters.ts` parses and writes it); money in the form is major units,
  in the URL minor units.
- **Works without JavaScript**: every page's content and the search, finder,
  filter and language forms are plain HTML forms or links. Script adds the sheet,
  the apply card's live quote, the save heart, motion and the toast. A hidden
  state (`MaskedHeading`) is added by script only, never by the server
  or CSS alone. There is deliberately **no `loading.tsx`**: a streamed boundary
  leaves a no-JavaScript visitor on a skeleton and turns a `notFound()` into a
  200 (`tests/e2e/shell.spec.ts` fails if a boundary appears on `/` or
  `/schools`).
- **Motion** (D-0034): CSS only, on the three duration tokens and two easings;
  same-document View Transitions for a filter change and a school card opening
  a school (`src/lib/view-transition.ts`), skipped for reduced motion; a
  `view-transition-name` is set from script for one transition and removed.
  `tests/unit/motion-tokens.test.ts` fails the build on a raw duration, easing
  or `transition-all` anywhere in `src/`.
- **Accessibility and performance** (D-0035): `tests/e2e/a11y.spec.ts` runs axe
  (WCAG 2.2 A and AA plus best practice, no rule disabled) on every page and
  open state in both languages and both themes. Webfonts are
  `font-display: optional` and preloaded; one catalogue read per request
  (`read-destinations.ts`, React `cache`); `currentActor()` is memoised per
  request so the layout and the page resolve the session once.
- **Tokens**: `src/design/tokens.ts` is the typed source, `globals.css` mirrors
  it, and `tests/unit/design-tokens-sync.test.ts` and
  `design-tokens-contrast.test.ts` keep both honest, in light and dark.
  `@source not` in `globals.css` keeps Tailwind from compiling the wrong examples
  quoted in `docs/`.

## Backend architecture

### API

Routes live under `/api/v1/`. The `v1` prefix exists from day one so mobile
clients, which cannot be force-updated, can be supported across changes.

Response envelope:

```jsonc
// success
{ "data": { ... } }

// failure
{ "error": { "code": "forbidden", "message": "...", "details": { ... } } }
```

Error codes map to HTTP status in `src/server/http/responses.ts` — the only
file that knows about status codes.

`withErrorHandling` wraps every route. An unexpected throw is logged
server-side and returned as a generic 500. Stack traces, SQL and table names
are never returned to a client.

The full route list is in `docs/PROJECT_STATE.md`. Every capability a page has
is also a route here (the Android test, `AGENTS.md` section 0); the public
catalogue reads are below.

#### Public catalogue reads

Anonymous access is allowed; only published records are ever returned.

- `GET /api/v1/schools` — paged search. Parameters (unknown keys, like any invalid value, are a 422 `validation_failed`):
  `page`, `pageSize` (max 50), `name`, `country`, `city` (slug), `courseType`,
  `currency`, `minPrice`/`maxPrice` (integer minor units; **require
  `currency`**), `priceUnit` (optional: `per_week`, `per_course` or `per_night`;
  see below), `minDuration`/`maxDuration` (weeks, matched as an overlap with
  a course's `minWeeks`..`maxWeeks`), `level` and `sort`. `level` is the
  student's current CEFR level (`A1`..`C2`): it matches schools with a
  published course that has no minimum level or one at or below it, and is
  evaluated in the same `EXISTS` as the other course filters, so ONE course must
  satisfy every course criterion together.
  `priceUnit` says which unit the price bounds and a price sort mean. Without
  it `minPrice`/`maxPrice` compare minor units against every published course
  whatever its `price_unit`, so "at most 300" also matches a 150.00 whole-course
  package. With it, the unit is one more criterion on the same course inside the
  same `EXISTS` (so one course must satisfy the unit, the currency and the
  bounds together), and a price sort orders by the lowest price in that unit and
  currency. It is a filter on its own too, like `currency`: a school qualifies
  if it has a published course priced in that unit. Absent, behaviour is
  unchanged. The web filters send `priceUnit=per_week` whenever they send a
  price or a price sort.
  Each result's `prices` is one entry per currency AND unit
  (`{ currency, unit, lowestPriceMinor }`, where `lowestPriceMinor` is the
  cheapest ladder rate, not the list price (D-0069), sorted by currency, then
  `per_week`, `per_course`, `per_night`), so a weekly price and a package are
  never merged into one "lowest": a UI labels each line with its own unit. When
  `priceUnit` is in the query the entries are limited to that unit, and, when
  there are price bounds, to the bounded currency and the matching courses
  (the lowest MATCHING price), and the price sort uses the same unit and
  bounds, so the figure a card shows, the filter that matched it and its place
  in the order agree. Without `priceUnit` the entries cover every published
  course. The school page and the shortlist use the same grouping.
  Every free-text parameter (`name`, `country`, `city`, `currency`) rejects a
  NUL byte (`\u0000`) with a 422 `validation_failed`: Postgres cannot store it
  and answered 500.
- `GET /api/v1/schools/[slug]` — a school with all its published courses,
  accommodation and gallery. It carries the same five course-derived fields as
  a search result (`courseTypes`, `lessonsPerWeek`, `minEntryLevel`, `ageRange`,
  `weeks`), built by the same query over published courses and with the same
  "open" rules. `weeks` is null for a school with no published course (and then
  `courseTypes` is `[]` and the rest null): `minEntryLevel`, `lessonsPerWeek`
  and `ageRange` are only meaningful when `weeks !== null`, since a null level
  means "open to all levels" for a school with courses and "nothing to
  describe" for one without. `prices` is empty then too.
- `GET /api/v1/schools/[slug]/courses/[courseSlug]` — one published course with
  its school, the school's published accommodation and the school's other
  published courses (`{ course, school, accommodations, otherCourses }`). 404
  when the school or course is unpublished or the course belongs to another
  school. Each entry of `otherCourses` is a whole `CourseSummary` (the same
  fields as `course`; it used to be a six-field stub, so this is additive), so a
  client can draw a sibling as a card with its facts and price.
- `POST /api/v1/applications` — starts an application for a course
  (`courseId`, optional `durationWeeks`, `accommodationId`, `studentUserId`,
  `intendedStartDate`, `expectedTotalMinor`, `expectedCurrency`). No price is
  ever sent: the service computes the quote from the course row.
  **Contract (W6):**
  - `durationWeeks` must be a JSON number (not a string, array or boolean:
    `"4"`, `"1e1"`, `[4]` and `true` are 422), a whole number inside the
    course's own `minWeeks..maxWeeks` (`maxWeeks` null is open-ended, so a long
    stay past 520 weeks is allowed while the total fits), and never more than
    2,147,483,647 (`MAX_WEEKS`, the largest `applications.duration_weeks` integer
    holds; beyond it is `422 weeks_out_of_range`, not a database 500), and is REQUIRED when
    the course is priced per week. Before W6 an omitted duration on a per-week
    course was accepted and quoted as one week, and any number from 1 to 520
    was accepted; a client that relied on either must now send the weeks.
  - A refused quote is `422 validation_failed` whose `error.details` is
    `{ reason, minWeeks, maxWeeks }`, `reason` being `weeks_required`,
    `weeks_out_of_range`, `weeks_not_integer`, `amount_invalid` or `overflow`
    (the total would not fit the `quoted_total_minor` integer column). A body
    that does not fit the schema has `details: { reason: "invalid_request" }`.
    Nothing is created. A client words the message from `reason` in its own
    language; `message` is English.
  - **Confirming what was shown.** `expectedTotalMinor` and `expectedCurrency`
    (both or neither; one alone is a 422) are the total and currency the person
    saw. The course is read `FOR SHARE` inside the creating transaction, so the
    quote is of the row as it is when the application is inserted. If the
    server's total or currency differs from the expected pair the answer is
    `409 conflict` with `details: { reason: "quote_changed", quote, course }`
    (the fresh `Quote`, and the course's price fields and week limits) and
    nothing is created; the client shows the new quote and asks again with the
    new figures. Omitted, the server quotes and stores whatever the price is
    now, so a native app or an older page behaves as before. They are a
    confirmation only: the server never uses them as a price.
  - **A course that cannot be quoted** (a `price_unit` that is not `per_week` or
    `per_course`, which the schema allows today, or week limits that are not
    usable) is a catalogue data fault, so `create` answers `500 internal` with a
    generic message and creates nothing, rather than a 422 the caller could
    never fix. `withErrorHandling` logs every `internal` AppError, cause
    included, to the server log (never to the client), so the fault is seen.
  - **Order of refusals.** Who may apply (the parent's ACTIVE guardianship, the
    agent's ACTIVE link) is settled before anything is said about weeks or
    price, so an unlinked agent or a revoked parent gets 403, never a
    `quote_changed` 409. `expectedCurrency` is compared case-insensitively. The course page offers no application for such a course.
    Follow-up (TASKS): a `NOT VALID` CHECK on `courses.price_unit` once a
    production row audit shows nothing needs it.

### The quote

`src/server/domain/quote.ts` holds `computeQuote({ priceAmountMinor,
priceCurrency, priceUnit, enrolmentFeeMinor, weeks, minWeeks, maxWeeks })`:
per-week tuition is `price x weeks`, a per-course price is itself, and the
one-off enrolment fee is added once. It is pure integer arithmetic on minor
units (every input and every product is checked to be a safe integer and to fit
the column; a float or an overflow throws a typed `QuoteError`), never converts
currency, and never includes accommodation, which is paid to the school.
`ApplicationService.create` stores its result, and the course page imports the
same function to show the total while a family chooses weeks, so the figure on
screen is the figure stored (`tests/integration/application-quote.test.ts`
asserts it for each price unit and for KWD and JPY).

Each search result also carries a summary derived from the school's PUBLISHED
courses (one grouped query per page, never a join on the main query). They
cover ALL published courses, not only the courses matched by the active
filters (`prices` is the one exception: it follows `priceUnit` and price bounds, above). An unset
limit on any course means that course is open on that side, so it opens the
school-level bound:

| Field            | Rule                                                                                                                                                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `courseTypes`    | Distinct types, in `COURSE_TYPES` order.                                                                                                                                                                                                                       |
| `lessonsPerWeek` | `{ min, max }` over courses that set it; `null` if none does.                                                                                                                                                                                                  |
| `minEntryLevel`  | Lowest `min_english_level`; `null` if any course has no minimum (open to all levels).                                                                                                                                                                          |
| `ageRange`       | `{ min, max }`: smallest `min_age`, largest `max_age`; a side is `null` if any course sets no limit on it; the whole value is `null` when neither side is limited. A 16+ course beside a course with no age limits gives `null`, not `{ min: 16, max: null }`. |
| `weeks`          | `{ min, max }`: shortest `min_weeks`; `max` is `null` if any course is open-ended.                                                                                                                                                                             |

### Services

A service:

- takes an `Actor` first,
- validates its own input,
- checks authorisation itself rather than trusting its caller,
- throws `AppError` and never builds a `Response`.

## Database architecture

PostgreSQL, accessed through Drizzle. Schema is defined in TypeScript under
`src/server/db/schema/`, and migrations are generated from it and committed.

Design principles:

- Domain vocabularies are declared once in `src/server/domain/enums.ts` and the
  Postgres enums are generated from those arrays, so the two cannot drift.
- Real invariants are **database constraints**, not only TypeScript. A future
  service that forgets a check still cannot write contradictory data.
- Money is an integer in minor units plus an ISO 4217 code.
- Sensitive state changes are append-only (`application_status_events`,
  `document_access_log`).

Full entity documentation: `docs/DATABASE.md`.

### AI Agent Control Room (D-0036)

`src/server/domain/ai-agents.ts` (vocabularies, state machines, derived
status, the eight planned agents) → `src/server/services/ai-agent-*.service.ts`
(registry, executions, approvals; `ai-agent-reporter.ts` is the typed facade an
agent uses) → `src/app/api/v1/admin/agent*` (admin REST) → `src/app/admin/agents/`
(overview, `[key]`, `executions/[id]`, `history`) built from
`src/components/admin/agents/`. Not an agent framework: it records and
enforces; it does not decide what an agent does.

Model access goes through `src/server/ai/` (`ModelProvider`; Gemini, mock,
unavailable). Integration health is `ai-integration.service.ts` plus the
`ai_integration_checks` table. The first agent, `sales-advisor.service.ts`
with its pure rules in `src/server/domain/sales-advisor.ts` (D-0037), reports
through the same execution service, so every request is on the record.

## Authentication

**Implemented, first-party.** `docs/DECISIONS.md` **D-0017** supersedes the
Better Auth choice in D-0011; read D-0017 for why.

Not Clerk, Auth0, Supabase Auth, Firebase or Cognito — each holds identity
outside our database with no Saudi region, which would make the residency
posture (D-0012) hard to change. Everything lives in our own Postgres.

### Credential model

- Passwords: scrypt from `node:crypto`, cost parameters stored with each hash
  (`src/server/auth/password.ts`), in `user_credentials`. `users` holds no
  credential.
- Sessions: an opaque random token in an `HttpOnly`, `SameSite=Lax` cookie
  (`Secure` in production). Only its SHA-256 hash is stored, in `sessions`,
  with an expiry (30 days) and a `revoked_at`. Sessions are database-backed
  and revocable on purpose: a platform holding minors' data must be able to
  end a session immediately, which a stateless JWT cannot.

### Server-side verification

```
request
  → read the session tokens     cookie, then Authorization: Bearer
                                (currentActor(); sessionTokensFromRequest()
                                in the auth routes)
  → AuthService.actorFromCarriers the first token that is a live session:
                                hash, look up an unexpired, unrevoked one
  → load the user               and their scope: schoolIds,
                                guardedStudentIds (ACTIVE guardianships only)
  → Actor
```

Any failure returns the anonymous actor, never a partially populated one.

A native app sends the same token as `Authorization: Bearer <token>`,
obtained from `POST /api/v1/auth/token` (D-0024). When a request carries
both, the cookie is tried first and the bearer token second, so a stale
cookie cannot hide a valid token; logout revokes both (D-0029).

### Not built

- Email verification and password reset (need an email provider).

`users.auth_subject` is a leftover from the Better Auth plan and is unused.

## Authorisation

Enforced server-side, in two layers:

1. **Application layer** — pure predicates in `src/server/auth/`, unit tested,
   fed by the `Actor` that `AuthService.actorFromCarriers()` builds.
   `canAccessStudent`, `canAdministerSchool`, `canAccessApplication`, plus the
   status-transition rules in `src/server/domain/application-status.ts`.
2. **Database layer** — constraints today; row-level security is planned but
   **not implemented** (D-0008).

The frontend is never the security boundary. Hiding UI is presentation only.

Role summary:

| Role    | Can see                                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------ |
| student | their own record and applications                                                                                        |
| parent  | their own record; a student's only via an **active** guardianship (being named on an application grants nothing, D-0027) |
| school  | applications sent to schools they are a member of; never the applicant's editable profile                                |
| agent   | only applications explicitly assigned to them                                                                            |
| admin   | everything; internal only, never a public registration option                                                            |

## File storage

**Not implemented.** See `docs/DECISIONS.md` D-0007.

The `documents` table stores metadata and an opaque `storage_key`. The design
requirement is fixed regardless of provider: the bucket is private, the key
alone grants nothing, and access is via a short-lived signed URL issued after a
server-side authorisation check and recorded in `document_access_log`.

## Integrations

None are live. Visa, flights, accommodation booking and payments are
represented in the data model as journey stages so real providers can be
attached later without reshaping the schema. Until then these stages are
tracked manually or with simulated data.

Bridge Knowledge is an independent platform. It does not grant visas or issue
government approvals, and no copy may imply otherwise.

## Deployment

The human developer has a Vercel project for this repository. It has no
production domain yet, and it needs `DATABASE_URL` pointing at a Postgres 15+
database (steps in `README.md`). D-0009, the formal hosting decision, is
still open; Vercel is where it runs today, not a ratified choice.

### Data residency posture (D-0012)

Saudi Arabia's PDPL applies to Bridge Knowledge **regardless of where it is
hosted or incorporated** — it reaches any party outside the Kingdom processing
a Saudi resident's personal data, with no targeting test and no meaningful de
minimis.

It does **not**, however, mandate storing that data in the Kingdom. Transfer
abroad is permitted with safeguards. Since no SDAIA adequacy list has been
published, the practical route is Standard Contractual Clauses plus a
documented transfer risk assessment.

The posture is therefore:

- **Host outside the Kingdom for the MVP** — a Gulf-adjacent region (UAE or
  Bahrain) or the EU. Final choice belongs to D-0009.
- **Treat every deployment as a cross-border transfer** needing SCCs and a risk
  assessment.
- **Keep it portable.** No dependency may hold personal data somewhere that
  cannot follow us in-Kingdom later. This is precisely why D-0011 rejects
  managed identity providers.

Revisit when AWS `me-central-2` reaches general availability, a partner or
regulator requires in-Kingdom storage, or SDAIA publishes an adequacy list.

> This is an engineering assessment, not legal advice. Have Saudi-qualified
> counsel confirm the transfer mechanism and the rules covering minors before
> real user data is processed.

### Runtime requirements

The application builds as a standard Next.js app and needs a Postgres 15+
instance. `GET /api/v1/health` returns 200 when the database is reachable and
503 when it is not, suitable as a readiness probe.
