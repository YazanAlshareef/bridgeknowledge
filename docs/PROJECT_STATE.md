# Project state

**Updated:** 2026-10-23 by Claude Code, on `claude/fe-wave2-urls` (from `claude/fe-wave3-arabic`):
language in the address, English at the root and Arabic under `/ar` (D-0057). Before that, 2026-10-19 by
Claude Code, on `claude/fe-wave1-states` (from
`claude/integration-v1`): cursors, selection and interaction states (D-0055).
Before that, 2026-10-17 by Claude Code, on `claude/admin-sign-in` (from
`claude/hardening-links`): administrator sign-in and the agency pause (D-0052).
Earlier: 2026-10-10, the security, launch and compliance pass (D-0041 to D-0044).
**Stage:** Working product for the core loop: find a school, save and
compare, apply with a live quote, message the school, track the journey. The
redesign ("Ink & Paper", D-0030 to D-0035, waves W0 to W10) is complete. Not yet
in production use: it runs on invented demo schools, and nothing in it has been
read by a native Arabic speaker.
**Architecture:** D-0010 (Next.js App Router, Postgres 15+, Drizzle, logic in
`src/server/`, REST at `/api/v1/`, `Actor`-based authorisation).
**Authentication:** first-party sessions (D-0017, superseding D-0011); administrators
sign in separately with a second step (D-0052).
**Design:** "Ink & Paper": IBM Plex Sans and Plex Sans Arabic, one cobalt
accent, ink bands, generated city cards in place of photographs (D-0030),
motion by rule (D-0034), accessibility tested by axe (D-0035). The reference is
`docs/DESIGN_SYSTEM.md`.

Read this before starting work. It says what is **actually true in the
code**, not what is planned. If you find it wrong, fix it in the same pull
request as the code that made it wrong.

The 2026-09-23 multi-agent audit that used to open this file is in its git
history (`git log -p -- docs/PROJECT_STATE.md`). Its conclusion stands:
there was never a competing architecture.

---

## What a visitor can do today

| Who          | Can                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anyone       | Land on `/`, search from the hero or answer the four-question guided finder, filter `/schools` (country, city, course type, English level, currency, price per week, length) with the URL holding every choice, open a school and a course, see the quote for any number of weeks, read how it works, switch English / Arabic (two addresses per page, D-0057). Everything works with JavaScript off except the apply card and the save heart. |
| Student      | Register (signing in or registering from a course page returns to it with the weeks kept), save schools, compare saved schools, choose weeks on a course page, see the quote, start and submit an application, message the school, withdraw, record journey steps. The dashboard names one next step.                                                                                                                                          |
| Parent       | Everything a student can, plus: link to a child's student account (the child must accept, D-0023), then see and start applications for them.                                                                                                                                                                                                                                                                                                   |
| School staff | Register by claiming a published listing; once an administrator approves the claim (D-0022), see that school's applications, move them through review and offer, message applicants.                                                                                                                                                                                                                                                           |
| Agent        | **Paused (D-0052).** Cannot register; an existing agency account is refused at sign-in with a plain message. The code, `agent_links` and routes remain, dormant, behind `AGENCY_SIGN_IN_ENABLED`.                                                                                                                                                                                                                                              |
| Admin        | Signs in at `/admin/login` with a password and a second step (D-0052), then approves school claims, runs the control room, and so on. Made with `/admin/bootstrap` (first one) or `pnpm admin:promote`. Bypasses ownership checks.                                                                                                                                                                                                             |

## Language in the address (D-0057, 2026-10-23, branch `claude/fe-wave2-urls`)

Local, not CI: `pnpm format` clean and `pnpm verify:all` exit 0 (2395 unit in 89 files, 1096 integration in 54 files); `pnpm db:generate`: "No schema changes"; full `pnpm test:e2e` after the review round 712 passed, 8 skipped (the same conditional skips as before: SITE_INDEXING, seed, admin bootstrap), 2 failed in all 722 (both were an over-strict assertion in the new spec, fixed; the file then passed 78/78), on `E2E_PORT=3510`; the new spec `tests/e2e/language-urls.spec.ts` has 78 tests, `tests/unit/proxy-language.test.ts` 58. Front-end Wave 2; no business feature and no schema change.

- **Addresses.** English keeps every URL; Arabic is `/ar`, `/ar/schools`, `/ar/schools/x`. The proxy
  (`src/proxy.ts`) rewrites `/ar/x` to the route `/x` and passes the language in the request header
  `x-bk-locale` (always overwritten). `currentLocale()` reads that header first, then the cookie, then
  `Accept-Language` (`resolveRequestLocale`; the mobile API's `resolveLocale` is unchanged). The
  private areas (dashboard, account, applications, admin, school, dev) have one address and follow the
  cookie. A GET to an unprefixed page from a visitor whose cookie, else browser, says Arabic gets a
  307 to the `/ar` address; a crawler gets English. `/api`, `/_next`, files, `robots.txt`,
  `sitemap.xml` and the share card are never prefixed (an `/ar` copy is a 404).
- **Links.** `localizedHref(path, locale)` (`src/lib/locale-path.ts`) is used by every internal link,
  form action, redirect and `?next=` on a public page. `tests/unit/links.ts` renders the components
  in Arabic and fails on any link that leaves `/ar`.
- **Metadata.** Every public page goes through `pageMetadata` (`src/components/seo/page-metadata.ts`):
  title and description in the page's language, a self-canonical per language, `hreflang` en, ar and
  x-default (absolute, reciprocal), `og:locale` and its alternate, the share card. `layout.tsx` has
  the brand in the title template in the page's language. The sitemap lists each URL in both
  languages with alternates; `robots.txt` hides the private paths in both.
- **The switch.** The toggle is in the phone header bar (and the desktop bar and footer), shows each
  language in its own script, moves to the same page in the other language in place (scroll, typed
  values and focus kept) and says the change in a live region in the new language. The no-JS form
  post answers 303 to the other address.
- **Mixed text.** A school's own text inside an Arabic page is `<bdi lang="en">`; name, search and
  text-area fields are `dir="auto"`; a price is one isolated run.
- **Does not work / not verified:** see "Language in the address (D-0057) — left" in `docs/TASKS.md`
  (real screen readers, Safari, Firefox, Google's handling, native Arabic).

## Cursors, selection and interaction states (D-0055, 2026-10-19, branch `claude/fe-wave1-states`)

Local, not CI: `verify:all` green (2164 unit, 1090 integration), full e2e 607 passed, 3 skipped. Front-end polish Wave 1; no business feature and no schema change.

- **Cursors:** one base-layer rule in `src/app/globals.css` (pointer, `not-allowed`,
  `progress`); the 16 per-component cursor utilities it covers are gone and a unit
  test (`tests/unit/interaction-states.test.ts`) keeps them gone.
- **Loading Button:** no longer `pointer-events: none` (that lost the cursor).
  `BusyGuard` (`src/components/ui/busy-guard.tsx`, mounted in the root layout) swallows
  a click, or the Enter or Space that becomes one, on any busy button or link.
- **Cards:** on a school card the city, summary, facts, accreditations and price can be
  selected and copied (`CARD_TEXT_CLASS`); the title is still the one link and the rest
  of the card still opens it. `ApplicationCard` is no longer one wrapping link: the title
  is the link (same accessible name, by `aria-labelledby`), the reference and the quoted
  figure are selectable, and a copy button beside the reference copies it and toasts.
- **Form chrome:** `::selection` (tokens `selection`, `selection-ink`; band text on
  `band-accent` on an ink band), `caret-color`, autofill held on `--bk-surface` and
  `--bk-ink`, a tap highlight (token `tap-highlight`), and a disabled input, select or
  textarea that dims and takes the sunken fill.
- **Not verified:** real screen readers, Safari, Firefox, a real touch device, and real
  browser autofill (the rule is read, not triggered). The compiled stylesheet carries the
  standard `:autofill` only; the build maps `:-webkit-autofill` onto it.
- The Arabic copy for the copy button (`copyReference`, `referenceCopied`, `copyFailed`)
  is on the native-read list in `docs/TASKS.md`.

## Administrator sign-in (D-0052, 2026-10-17)

Local, not CI: the integration, unit and targeted end-to-end suites passed on
`claude/admin-sign-in` (counts in `docs/AI_HANDOFF.md`). Nothing here has run
against production.

- **Door:** `/admin/login` (English and Arabic). Email and password create a
  5-minute single-use challenge; an authenticator code (TOTP) or a one-time
  recovery code then issues an 8-hour session (30 minutes idle). The public
  `/login`, `/api/v1/auth/login` and `/api/v1/auth/token` refuse an administrator
  with a pointer here. API: `/api/v1/admin-auth/{login,enrol/start,enrol/complete,verify,bootstrap}`
  and `POST /api/v1/admin/auth/password`.
- **Needs** `ADMIN_2FA_KEY` (32 bytes, base64, not obviously patterned). Without it admin
  sign-in answers a neutral 503 (cause in the server log). `ADMIN_BOOTSTRAP_TOKEN` (32+ characters) is only for creating the first
  administrator at `/admin/bootstrap`, which is a 404 otherwise.
- **First administrator:** register a normal account, set the token, open
  `/admin/bootstrap`. Or `pnpm admin:promote <email>`, which prints a one-time enrolment
  code (once); the account enters it at its first `/admin/login` to set up its
  authenticator.
- **Interrupted setup:** the enrolment code is spent when enrolment completes, and a
  bootstrap-made administrator can resume with the same token and password for 24 hours.
- **Recovery:** ten recovery codes shown once at setup. Both lost: `pnpm admin:reset-2fa <email>`
  (database access; prints a new enrolment code; production needs the owner's approval). Keep a second administrator.
- **Audit:** `admin_audit_events`, append-only (trigger, and `REVOKE` in `scripts/sql/app-role.sql`).
- **Agency (human education agents) is paused**, not removed: `AGENCY_SIGN_IN_ENABLED = false`.

**Not done / known limits:** no QR code (manual key and `otpauth://` link); no
passkeys; no email, so no password reset for anyone, administrators included
(change is by `POST /api/v1/admin/auth/password`, which needs the current
password); the bootstrap UI was exercised in a browser by hand only (the shared
end-to-end database always has administrators); other pages still mention
counsellors and agencies (`docs/TASKS.md`).

## Agent organisation layer (D-0051, 2026-10-17, branch `claude/agent-org-control-plane`)

**Backend only; no screen yet.** Agents have a tier (executive, lead, task), a
department and a parent; tasks nest four levels deep and are assigned to agents;
what an agent decided, whom it drafted a message to and what code it reported
are stored as history. It is all reachable by administrators at
`/api/v1/admin/agent-org`, `agent-tasks`, `agent-decisions`, `agent-contacts`
and `agent-code-changes`. **Nothing here runs an agent**: no department agent
is registered, enabled or connected, and there is no demo data. A contact is
shown as sent only with a person's approval, a working integration check and
the provider's message id (email is not configured, so none can be); a commit
or pull request is the agent's report, never GitHub-verified. Migration 0022 is
not applied to any shared database.

## AI Agent Control Room (D-0036, 2026-10-09)

Administrators only. `/admin/agents` (overview, approval queue, directory,
activity), `/admin/agents/[key]`, `/admin/agents/executions/[id]`,
`/admin/agents/history`; REST under `/api/v1/admin/agent*`. English and Arabic,
polling live view, loading/empty/error/disconnected states.

**Honest state:** the eight agents (Marketing, Omnichannel Support, Sales
Advisor, Admissions, Visa, Student Care, Complaints, Pricing and Database) are
registry rows. **Four have code**: the Sales Advisor (D-0037, `/advisor`), the
Support agent (D-0038, `/support`, website text only), Complaints Resolution
(D-0039, `/complaints`) and Admissions (D-0040, `/admin/admissions`, drafts only). Each becomes "Connected" only after a request has really
run. The other four are **planned** and do nothing. There is no HTTP ingestion
for an out-of-process agent, the knowledge base starts empty, and there is no
language model unless `GEMINI_API_KEY` and `GEMINI_MODEL` are set (they are not
in any environment yet, and the Gemini provider has never made a real call).
Integration health on the overview lists catalogue and Gemini as built, email,
Almatar, college channels and payments as not built. Config and
implementation-status editing exist as API (`PATCH /agents/[key]`,
`POST /agents/[key]/status`) but have no UI.

## Support and knowledge (D-0038, 2026-10-10)

`/support` (public; ask a question, see the source and date of each answer, send
it to staff if signed in, read replies), `/admin/knowledge` (write, verify,
retire articles), `/admin/support` (cases queue). REST: `/api/v1/support/answer`,
`/api/v1/support/cases`, `/api/v1/admin/knowledge*`, `/api/v1/admin/support-cases`.
The knowledge base starts **empty**: until staff write and verify public articles
the support agent answers nothing from articles and says so. No article content
has been written; none is invented here. Migration 0011.

## Complaints (D-0039, 2026-10-10)

`/complaints` (needs an account: file a complaint, see status and the staff reply),
`/admin/complaints` (queue, most serious first, the agent's staff-only draft, status
and reply). REST: `/api/v1/complaints*`, `/api/v1/admin/complaints*`. The agent
classifies by fixed rules, escalates serious ones and sends nothing. Not linked from
the site header. Migration 0013. Two agents plus this one are now "Connected" once
used: Sales Advisor, Support, Complaints; the other five are planned.

## Admissions (D-0040, 2026-10-11)

`/admin/admissions` (administrators only): prepare a draft enquiry for an application,
see what is missing or conflicting, edit and approve the text, then record that you
sent it yourself and what the college said. REST: `/api/v1/admin/admissions*`. The
agent writes from a fixed template using only catalogue and application facts and
**sends nothing**; there is no email provider and no verified college contact in the
database. Migration 0014. Four agents now have code (Sales Advisor, Support, Complaints,
Admissions); four are planned.

## Pages (`src/app/`)

| Path                                   | Notes                                                                                                                                                                                                           |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                    | Homepage: hero search, guided finder, catalogue strip (counted), the nine stages, destinations, course types, a short "why" list and a closing call to action. `src/components/home/*`, copy in `home-copy.ts`. |
| `/schools`                             | Search: filter panel (sheet on a phone), active chips, true total, sort, numbered pages. The URL is the state; results render on the server.                                                                    |
| `/schools/[slug]`                      | School: ink fact band, anchored tabs, course and accommodation cards (each course links to its page), a sticky "Choose a course" bar on a phone.                                                                |
| `/schools/[slug]/courses/[courseSlug]` | One course: facts, weeks, live quote, apply card (from `lg`) or bar and sheet below it. English and Arabic.                                                                                                     |
| `/compare`                             | Saved schools side by side (cards below `lg`). Student, parent and agent accounts.                                                                                                                              |
| `/how-it-works`                        | The nine stages, what the platform does and does not do, parents and agents, and the FAQ (the FAQ lives only here).                                                                                             |
| `/dashboard`                           | One next step, applications, saved schools, family and agency links. A school account is redirected to `/school`.                                                                                               |
| `/school`                              | School's applications grouped by status; claim state for a pending account.                                                                                                                                     |
| `/applications/[id]`                   | Stored quote, nine-stage journey rail, status actions behind a confirm dialog, message thread.                                                                                                                  |
| `/admin/login`, `/admin/bootstrap`     | Administrator sign-in (two steps, authenticator setup, recovery codes) and the one-time first-administrator page (404 unless a setup token is set and no administrator exists). `noindex`.                      |
| `/login`, `/register`                  | Field errors beside their fields; `?next=` returns the visitor to where they were, with their choices. Registration needs the agree-to-terms box and carries a honeypot field.                                  |
| `/privacy`, `/terms`, `/cookies`       | The privacy notice, terms of use and cookie notice, English and Arabic (D-0044). Written from the code; no business details yet.                                                                                |
| `/account/privacy`                     | Signed-in: ask for a copy of your data or its deletion, and read the answer. `noindex`.                                                                                                                         |
| `/admin/claims`                        | Administrators only: pending school claims, each decision confirmed in a dialog.                                                                                                                                |
| `/dev/design-system`                   | Every primitive, in both languages. Answers 404 when `VERCEL_ENV` is `production`; `noindex` elsewhere.                                                                                                         |
| `not-found`, `error`, `global-error`   | Designed 404 and failure pages, English and Arabic together on a failure (the layout may be what failed).                                                                                                       |

There is no `loading.tsx` on purpose (a streamed page breaks with JavaScript off
and turns a 404 into a 200; `docs/DESIGN_SYSTEM.md`).

Every page is translated (D-0019). A new page that is not yet translated
must mark its `<main lang="en" dir="ltr">`, so it stays readable inside an
Arabic site.

## API (`src/app/api/v1/`)

Every capability a page has is also here, so a mobile app can use it.

| Route                                             | Methods             |
| ------------------------------------------------- | ------------------- |
| `health`                                          | GET                 |
| `auth/register`, `auth/login`, `auth/logout`      | POST                |
| `auth/token` (native apps, D-0024)                | POST                |
| `auth/logout-all`                                 | POST                |
| `auth/me`                                         | GET                 |
| `schools`, `schools/[slug]`                       | GET                 |
| `schools/[slug]/courses/[courseSlug]`             | GET                 |
| `destinations`                                    | GET                 |
| `shortlist`                                       | GET, POST           |
| `shortlist/[id]`                                  | DELETE              |
| `shortlist/compare`                               | GET                 |
| `applications`                                    | GET, POST           |
| `applications/unread`                             | GET                 |
| `applications/[id]`                               | GET                 |
| `applications/[id]/transition`                    | POST                |
| `applications/[id]/journey/[stage]`               | POST                |
| `applications/[id]/messages`                      | GET, POST           |
| `applications/[id]/messages/read`                 | POST                |
| `school-claims`                                   | GET                 |
| `admin/school-claims`                             | GET                 |
| `admin/school-claims/[id]`                        | POST                |
| `guardianships`                                   | GET, POST           |
| `guardianships/[id]`                              | POST                |
| `agent-links` (D-0026)                            | GET, POST           |
| `agent-links/[id]`                                | POST                |
| `preferences/locale`                              | POST (JSON or form) |
| `account/data-requests` (D-0044)                  | GET, POST           |
| `admin/data-requests`, `admin/data-requests/[id]` | GET, POST           |

Errors are `{ error: { code, message } }`, with the status chosen in one
place, `src/server/http/responses.ts`. Request bodies are read with
`readJsonBody`, so a malformed body is a 422, never a 500.

A browser authenticates with the `bk_session` cookie. A native app calls
`POST /api/v1/auth/token` and sends `Authorization: Bearer <token>` to every
route (D-0024); it is the same revocable session underneath.

## Services (`src/server/services/`)

| Service               | Owns                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AuthService`         | Register, login, logout, session → `Actor`. scrypt hashes, hashed session tokens.                                                                 |
| `SchoolSearchService` | Public catalogue: search (with price lines, course-derived facts, level, unit), detail, one course (`getCourse`), `byIds`. Only listable schools. |
| `DestinationsService` | Countries, cities, currencies and course types that have schools. No dead-end filters.                                                            |
| `ShortlistService`    | Saved schools, and `compare`.                                                                                                                     |
| `ApplicationService`  | Create (quote computed by `domain/quote.ts` and stored), list, read, status transitions, journey steps.                                           |
| `MessagingService`    | One thread per application (D-0020).                                                                                                              |
| `SchoolClaimsService` | School claims and the administrator's decision on them (D-0022).                                                                                  |
| `GuardianshipService` | Parent-student links, accepted by the student (D-0023).                                                                                           |
| `AgentLinksService`   | Agent-student links, accepted by the student; revoking removes the agent from applications (D-0026).                                              |
| `PreferencesService`  | Locale choice, mirrored to the user's account.                                                                                                    |
| `HealthService`       | Database configured, reachable, and fully migrated. Public output is status words only.                                                           |
| `DataRequestsService` | Copy and deletion requests about one's own data; administrators list and answer them (D-0044).                                                    |
| `SitemapService`      | The listable schools and their published courses, for `sitemap.xml`.                                                                              |

Authorisation lives in `src/server/auth/`. `canAccessApplication` is the one
rule for who may read, update or move an application, and messaging uses it
too.

## The apply contract (W6)

`POST /api/v1/applications` takes the course, `durationWeeks` (required for a
per-week price, inside the course's own limits), optional accommodation and
student, and optionally `expectedTotalMinor` with `expectedCurrency`: the total
the person saw. No price is ever sent. The server computes the quote from the
course row (`computeQuote`, the same function the course page uses) and stores
it. If it differs from the expected pair the answer is **409 `conflict` with
`details.reason: "quote_changed"`** and the fresh quote; nothing is created, the
page shows the new total, and the person confirms again. Omitting the expected
pair keeps the older behaviour. Details: `docs/ARCHITECTURE.md`.

## Tests

W10 run: **1331 unit (48 files), 370 integration (25 files), 419 end-to-end**, all green; `format`, lint, typecheck and build clean. The 2026-10-10 pass runs **1420 unit (53 files), 385 integration (27 files) and 448 end-to-end** (447 passed in one full run; the one failure passed twice alone, see `docs/TESTING.md`).

- `pnpm verify` runs format, lint, typecheck, unit tests and the build. It
  touches no database.
- `pnpm verify:all` adds the integration suite, which is where every
  service, price rule and access rule is actually exercised.
- `pnpm test:e2e` builds and drives Chromium against the production build,
  with a database. It includes `a11y.spec.ts` (axe, WCAG 2.2 A and AA, every
  page and open state, English and Arabic, light and dark) and
  `layout-shift.spec.ts` (a throttled sweep). CI runs it in its own job, about
  13 to 16 minutes. If Chromium differs from the pinned build:
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium`.
- Fixture schools for the specs that need more data than the seed:
  `pnpm e2e:pager add|remove`, `pnpm e2e:school-page add|remove`.
- Suites by area: `docs/TESTING.md`.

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
- **Rate limiting** covers sign-in (per email and address), registration,
  messaging and privacy requests, shared in Postgres (D-0021). Public reads are
  not limited.
- **Row-level security** is deferred on purpose (D-0041). All access control is
  in the service layer; the runtime database role is meant to be least-privilege
  (`scripts/sql/app-role.sql`), which the owner applies in production.
- **Request guards** (D-0042): `src/proxy.ts` sets a nonce CSP on pages and
  refuses cross-site writes to `/api/*`; HSTS is in `next.config.ts`; JSON
  bodies are capped at 64 KiB.
- **Motion** (D-0043, D-0045): no scroll reveal and no hover fades; two
  scroll-linked effects (hero contour drift, journey line draw), CSS only. The
  language switch refreshes in place after loading the new fonts.
- **No email.** No verification, no password reset, no change-password form, no
  notifications; they wait for a provider (`docs/TASKS.md`).
- **The legal pages are incomplete** until the business details are added, and
  have had no legal review. Privacy requests are answered by hand.
- **Arabic** covers every page. Content the schools write (names, descriptions) and notes stored on an application stay in the language they were written in.
- **Photos.** There is no real school imagery. A school or destination with no
  photograph shows a generated, labelled "city card" ("Illustration" on its
  face). The page does not load an image whose address is not `http(s)` (without
  credentials) or a path on this site, and refuses one with a control character
  or a space in it.
- **No data for** start dates, class size, facilities, reviews, ratings, visa
  details, contact details, nationality mix or SAR prices. The design does not
  imply any of them. Prices stay in the school's currency and are never
  converted or compared across currencies (D-0014).
- **Native Arabic read.** Every Arabic string from W0 to W9 is unread by a
  native speaker. The list is in `docs/TASKS.md` under "W10: final QA".

## Known limits (verified in W10 unless marked)

- An unknown school, course or application address answers 404 with Next's
  error shell and no page content in the first response; with JavaScript off
  the page is blank (`docs/TASKS.md`, W9 and W10).
- A withdrawn or rejected application still shows the journey as live
  (`docs/TASKS.md`, W10).
- Saving and comparing need an account.
- Only Chromium has been tested; Safari and Firefox are UNVERIFIED. Same-
  document View Transitions are used where the browser has them; D-0034 records
  that Firefox before 144 and older Safari get the page without them.
- No `loading.tsx`, so no skeleton while a page loads (the skeletons exist and
  are deliberately unwired).
- First visit on a slow connection draws in the fallback face, not Plex
  (`font-display: optional`, D-0035).

## Deploying

The app runs on Vercel. It needs:

- `DATABASE_URL`: a Postgres 15+ connection string. Without it, every page
  that reads the catalogue fails at runtime.
- `NEXT_PUBLIC_APP_URL`: optional. Blank or unset falls back to Vercel's own
  `VERCEL_URL`.

Every production build runs `pnpm vercel-build` (`vercel.json`): it applies
migrations and seeds the demo catalogue only into a brand-new database (D-0025,
D-0028), then runs `next build`. `GET /api/v1/health` reports the database and
migrations. **Whether the Vercel project has a database attached is not
recorded in the repository: UNVERIFIED** (see "Needs the human developer" in
`docs/TASKS.md`). By hand: `pnpm db:migrate` and `pnpm db:seed`.
