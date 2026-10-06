# Project state

**Updated:** 2026-09-28 by Claude Code, against the code on branch
`claude/quirky-wozniak-9a5b76`.
**Stage:** Working product for the core loop: find a school, save and
compare, apply, message the school, track the journey. Not yet in
production use.
**Architecture:** D-0010 (Next.js App Router, Postgres 15+, Drizzle, logic in
`src/server/`, REST at `/api/v1/`, `Actor`-based authorisation).
**Authentication:** first-party sessions (D-0017, superseding D-0011).

Read this before starting work. It says what is **actually true in the
code**, not what is planned. If you find it wrong, fix it in the same pull
request as the code that made it wrong.

The 2026-09-23 multi-agent audit that used to open this file is in its git
history (`git log -p -- docs/PROJECT_STATE.md`). Its conclusion stands:
there was never a competing architecture.

---

## What a visitor can do today

| Who          | Can                                                                                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anyone       | Browse the homepage, search and filter schools (country, city, course type, price, currency), open a school, switch English / Arabic.                                                   |
| Student      | Register, save schools, compare saved schools side by side, choose weeks on a course page and see the quote, start and submit an application, message the school, record journey steps. |
| Parent       | Everything a student can, plus: link to a child's student account (the child must accept, D-0023), then see and start applications for them.                                            |
| School staff | Register by claiming a published listing; once an administrator approves the claim (D-0022), see that school's applications, move them through review and offer, message applicants.    |
| Agent        | Register, save and compare. Cannot apply for anyone yet; the dashboard and school pages say so.                                                                                         |
| Admin        | Approve or reject school claims at `/admin/claims`. Made with `pnpm admin:promote`, never through the site. Bypasses ownership checks.                                                  |

## Pages (`src/app/`)

| Path                                   | Notes                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `/`                                    | Homepage. English and Arabic. Built from `src/components/home/*`, copy in `home-copy.ts`.                    |
| `/schools`                             | Search with filters kept in the URL. English and Arabic.                                                     |
| `/schools/[slug]`                      | School detail: facts, courses (each links to its page), accommodation. English and Arabic.                   |
| `/schools/[slug]/courses/[courseSlug]` | One course: facts, live quote, apply card (sticky from `lg`) or bar and sheet below it. English and Arabic.  |
| `/compare`                             | Saved schools side by side. English and Arabic. Signed-in only.                                              |
| `/dashboard`                           | Applicant's applications and saved schools. A school account is redirected to `/school`. English and Arabic. |
| `/school`                              | School's applications, grouped by status. English and Arabic.                                                |
| `/applications/[id]`                   | Quote, nine-stage journey, status actions, message thread. English and Arabic.                               |
| `/login`, `/register`                  | English and Arabic.                                                                                          |
| `/admin/claims`                        | Administrators only: pending school claims. English and Arabic.                                              |

Every page is translated (D-0019). A new page that is not yet translated
must mark its `<main lang="en" dir="ltr">`, so it stays readable inside an
Arabic site.

## API (`src/app/api/v1/`)

Every capability a page has is also here, so a mobile app can use it.

| Route                                        | Methods             |
| -------------------------------------------- | ------------------- |
| `health`                                     | GET                 |
| `auth/register`, `auth/login`, `auth/logout` | POST                |
| `auth/token` (native apps, D-0024)           | POST                |
| `auth/logout-all`                            | POST                |
| `auth/me`                                    | GET                 |
| `schools`, `schools/[slug]`                  | GET                 |
| `schools/[slug]/courses/[courseSlug]`        | GET                 |
| `destinations`                               | GET                 |
| `shortlist`                                  | GET, POST           |
| `shortlist/[id]`                             | DELETE              |
| `shortlist/compare`                          | GET                 |
| `applications`                               | GET, POST           |
| `applications/unread`                        | GET                 |
| `applications/[id]`                          | GET                 |
| `applications/[id]/transition`               | POST                |
| `applications/[id]/journey/[stage]`          | POST                |
| `applications/[id]/messages`                 | GET, POST           |
| `applications/[id]/messages/read`            | POST                |
| `school-claims`                              | GET                 |
| `admin/school-claims`                        | GET                 |
| `admin/school-claims/[id]`                   | POST                |
| `guardianships`                              | GET, POST           |
| `guardianships/[id]`                         | POST                |
| `agent-links` (D-0026)                       | GET, POST           |
| `agent-links/[id]`                           | POST                |
| `preferences/locale`                         | POST (JSON or form) |

Errors are `{ error: { code, message } }`, with the status chosen in one
place, `src/server/http/responses.ts`. Request bodies are read with
`readJsonBody`, so a malformed body is a 422, never a 500.

A browser authenticates with the `bk_session` cookie. A native app calls
`POST /api/v1/auth/token` and sends `Authorization: Bearer <token>` to every
route (D-0024); it is the same revocable session underneath.

## Services (`src/server/services/`)

| Service               | Owns                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| `AuthService`         | Register, login, logout, session → `Actor`. scrypt hashes, hashed session tokens.                      |
| `SchoolSearchService` | Public catalogue: search, detail, `byIds`. Only listable schools (published, with a published course). |
| `DestinationsService` | Countries, cities, currencies and course types that have schools. No dead-end filters.                 |
| `ShortlistService`    | Saved schools, and `compare`.                                                                          |
| `ApplicationService`  | Create (quote captured at creation), list, read, status transitions, journey steps.                    |
| `MessagingService`    | One thread per application (D-0020).                                                                   |
| `SchoolClaimsService` | School claims and the administrator's decision on them (D-0022).                                       |
| `GuardianshipService` | Parent-student links, accepted by the student (D-0023).                                                |
| `AgentLinksService`   | Agent-student links, accepted by the student; revoking removes the agent from applications (D-0026).   |
| `PreferencesService`  | Locale choice, mirrored to the user's account.                                                         |
| `HealthService`       | Database configured, reachable, and fully migrated.                                                    |

Authorisation lives in `src/server/auth/`. `canAccessApplication` is the one
rule for who may read, update or move an application, and messaging uses it
too.

## Tests

As of the W6 update: **709 unit, 353 integration, 208 end-to-end**, all green.

- `pnpm verify` runs format, lint, typecheck, unit tests and the build. It
  touches no database.
- `pnpm verify:all` adds the integration suite, which is where every
  service, price rule and access rule is actually exercised.
- `pnpm test:e2e` builds and drives Chromium. CI runs it separately.

## What is absent, and matters

Honest gaps a new developer should know before promising anything:

- **No notifications.** A message or status change is seen the next time
  the other side opens the application; both dashboards show a count of
  unread messages. The UI says so.
- **Guardian requests have no notification.** A student sees a parent's
  request at next sign-in (D-0023).
- **No document upload.** `documents` and `document_access_log` tables
  exist; no service, no storage provider (D-0007).
- **No promotions.** `promotion_codes` and `promotion_redemptions` exist;
  nothing reads them.
- **No admin screens** for moderation of listings or accounts.
- **School claims need an administrator** (D-0022). Someone must work the
  queue at `/admin/claims`; nothing checks claims automatically yet.
- **Rate limiting** covers sign-in, registration and messaging, shared in
  Postgres (D-0021). Public reads are not limited.
- **Row-level security** is planned, not implemented (D-0008). All access
  control is in the service layer.
- **Arabic** covers every page. Content the schools write (names, descriptions) and notes stored on an application stay in the language they were written in.
- **Photos** are labelled placeholders. There is no real school imagery.

## Deploying

The app runs on Vercel. It needs:

- `DATABASE_URL`: a Postgres 15+ connection string. Without it, every page
  that reads the catalogue fails at runtime.
- `NEXT_PUBLIC_APP_URL`: optional. Blank or unset falls back to Vercel's own
  `VERCEL_URL`.

Then run `pnpm db:migrate` and `pnpm db:seed` against that database once.
