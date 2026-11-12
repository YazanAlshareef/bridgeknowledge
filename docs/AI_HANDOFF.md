# AI handoff

Newest entry first. **Every AI that does meaningful work adds an entry.**

This file is the history. Current state, tooling and the next action are in
[`handoff/HANDOFF.md`](../handoff/HANDOFF.md) (start at `handoff/README.md`).

Be honest. A handoff that says "I got halfway and here is where it breaks" is
worth far more than one that claims success.

---

## 2026-11-11 — Claude Code (Builder 4) — The second catalogue load ran on Production; docs brought up to date

**Branch:** `claude/docs-after-load2` (docs only, no code change). Status labels: VERIFIED = read in this repository;
REPORTED = told to the builder by the prompt writer, who had it from the owner (the builder has no access to Vercel or Neon).

**What ran.** REPORTED: on 2026-11-11 the owner ran the second Production load through the same Vercel route as the first
(D-0067): two Production-only variables, a Redeploy, then both variables deleted. The owner dismissed Vercel's "redeploy
needed" banner without redeploying; a redeploy would skip ("this exact file is already loaded").

- **File and commit.** Fingerprint `ac7e1f4cb36176a5ced73200a44d6d77ef0b3c1440bed3e8c3004de35b9c2f6b` at `main` `1f52aec`
  (PR #53). VERIFIED here: `git show 1f52aec:data/catalogue/schools.merged.json | sha256sum` gives exactly that value.
- **Result (REPORTED, from the build log as the owner read it).** `MODE: APPLIED`; `Post-check clean`; 42 published, 20
  archived, 0 draft or demo. The owner did not count the UPDATE and CREATE lines or the "price varies by season" warnings,
  so those counts are not confirmed by anyone.
- **What changed on the live site** (code: PR #54 `708ce50`, importer flag: PR #55; data: PR #53). VERIFIED from the file at
  `1f52aec` unless marked: 42 ready schools, 121 courses; **Arabic summaries** on all 42 schools (`summaryAr`); **30
  seasonal estimates** (`priceVariesBySeason`: 8 courses and 22 accommodations, so the card shows "(estimate)" and an
  application quote is indicative); **intake notes on 100 courses** and **dated intakes on 30**; **21 courses carry
  neither dates nor a note**; a **price note on all 121 courses**. REPORTED by the prompt writer: the first paragraph of
  some notes was edited in this batch. VERIFIED in code (PR #54, D-0068 and D-0069): the school header, card, shortlist,
  price sort and filters use the cheapest ladder rate and filters match by range overlap; the course's price note is shown
  on the course page, the quote summary and cards; an application with no stored total says "Price to be confirmed by the
  school" (and tells a school viewer to confirm the price with the applicant); an empty start-dates state links the school's
  own page and shows intake notes; Arabic pages show the English summary honestly (marked "English only") until an Arabic
  one exists. Not checked on the live site by the builder.
- **Rollback.** The Neon backup branch `before-catalogue-1106` still exists (REPORTED; it predates this load). It is a full
  copy of live data from before the first load; the owner deletes it after checking the live site.

**Things the next AI should know.** The load is one-shot per file: a redeploy of the same file skips. A new fingerprint
re-applies the whole file (`docs/catalogue/LOAD_RUNBOOK.md`, "The next load"). The 20 demo schools are archived, not
deleted. `estimate` now has two meanings the database cannot tell apart: an inferred currency or unit, and a price that
varies by season.

**Recommended next action.** The owner looks at the live site (Arabic pages especially) and tells the session what is
wrong; then the native Arabic read of the 42 summaries (`docs/catalogue/ARABIC_REVIEW.md`); then price-list emails
(`docs/catalogue/NEXT_BATCH.md`) once the owner approves the wording.

---

## 2026-11-10 — Claude Code (Builder 4) — The first catalogue load ran on Production; docs brought up to date

**Branch:** `claude/docs-after-load` (docs only, no code change). Status labels: VERIFIED = read in this repository;
REPORTED = told to the builder by the prompt writer (the builder has no access to Vercel or Neon).

**What ran.** REPORTED: on 2026-11-10 the owner started the load on Production **inside the Vercel Production deploy**
(D-0067, PR #49): two Production-only variables (`CATALOGUE_LOAD_APPROVAL`, `CATALOGUE_LOAD_SHA256`), a Redeploy, then both
variables removed by the owner. No database secret was ever stored in GitHub (the Actions route, D-0066, was removed).

- **File and commit.** The data file's sha256 was `967cfdce2d0f96b2b3f9676ef41c8835db2900405e0508dd6c1d88cb2dcc93cb`,
  at `main` `b81cf9b`. VERIFIED here: `sha256sum data/catalogue/schools.merged.json` at `b81cf9b` gives exactly that value.
- **Result (REPORTED, from the build log).** `MODE: APPLIED`; Published 42, Draft 0, Archived 20, demo schools still
  published 0; `Post-check clean`. the owner opened `/api/v1/health` (it is behind the access code: HTTP 401 without it, VERIFIED by the prompt writer) and
  reported `publishedSchools` 42, `archivedSchools` 20, database and migrations `ok`.
- **Migrations.** The load refuses to run unless migrations 0024, 0025 and 0026 are all recorded, so 0026
  (`catalogue_loads`) being recorded is implied by the load having run (REPORTED; not checked on the database by the builder).
- **What the 42 are.** VERIFIED from the file: 42 rows with `loadStatus` `ready` in Ireland 5, Australia 9, United States 3,
  Canada 5, United Kingdom 9, New Zealand 8, Malta 3. The other schools in the file are not loaded (they wait for a price
  list or a review): `docs/catalogue/NEXT_BATCH.md`.
- **The 20 invented demo schools** were archived, not deleted (D-0064). They are still in the database.
- **Rollback.** The Neon backup branch `before-catalogue-1106` still exists (REPORTED); the owner deletes it after
  checking the live site, because it holds a full copy of live data. The runbook's Rollback section prefers archiving.

**How the next load works** (`docs/catalogue/LOAD_RUNBOOK.md`, "The next load, short path"). The load is **one-shot per
file**: the table `catalogue_loads` records each loaded file's sha256, in the same transaction as the data. A deploy of the
same file skips. A **new** fingerprint (any change to the data file) re-applies the **whole file**: with `--publish`
every school, course and accommodation row the file lists is set back to `published`, fields that differ are overwritten
(including later administrator edits), and the demo schools are archived again; a school the owner archived is
republished if the file still lists it. Going back to an earlier recorded fingerprint (A, B, A) is skipped.

**Known and not changed here (docs only).** `data/catalogue/schools.merged.json` still says
`"status": "MERGED_NOT_LOADED"` in its header; changing the file would change its fingerprint, so it was left alone.
Rows stored at a 2026 fee year need a re-read on or after 1 January 2027 (`docs/catalogue/NEXT_BATCH.md`, section D).

**Docs updated in this entry's branch:** `docs/MVP_READINESS.md` (every stale line), `docs/LINKS.md`, `docs/TASKS.md`
(owner list at the top), `docs/catalogue/LOAD_RUNBOOK.md` (next-load short path).

---

## 2026-10-19 — Claude Code — Cursors, selection and interaction states (Wave 1)

**Branch:** `claude/fe-wave1-states` (from `claude/integration-v1` at `16fdb5b`), local
commits only, not pushed, no pull request. Decision: **D-0055**. No schema change
(`pnpm db:generate`: "No schema changes"). Local results, not CI. Results (local, not CI): `pnpm verify:all` exit 0 (2164 unit, 1090 integration); full `pnpm test:e2e` 607 passed, 3 skipped (as before), 0 failed, on `E2E_PORT=3460`; the new spec has 85 tests.

**Request (lead):** front-end polish Wave 1, no business feature: fix cursors, text
selection and copy, and interaction states. Tests first.

- **Cursors.** Tailwind v4's preflight sets no cursor, so every control showed the
  arrow (claim true). One `@layer base` rule set in `globals.css` (pointer, `not-allowed`,
  `progress`, all in `:where()`); 16 per-component cursor utilities removed (18 existed;
  the 2 kept are the range field's wrapper label); a unit test fails if one returns.
- **Loading Button.** `aria-busy:pointer-events-none` removed; `BusyGuard`
  (`src/components/ui/busy-guard.tsx`, in the root layout) swallows the click, and the
  Enter or Space that becomes one, on a busy button, `[role=button]` or link. The press
  scale skips a busy button (`PRESS` now has `not-aria-busy`; two assertions in
  `motion-render.test.tsx` were updated to the new string).
- **Cards.** `CARD_TEXT_CLASS` (`relative z-10 w-fit max-w-full cursor-text select-text`)
  raises the city, summary, facts (`FactList selectable`), accreditations and price above
  `SchoolCard`'s stretched link. `ApplicationCard` is a `div` with the title as the
  stretched link and `aria-labelledby` keeping the link's old name (`shell.spec.ts` finds
  it by `/BK-/` and still does); the reference and the quoted figure (`QuotedTotalLine
selectable`) are raised; `CopyReferenceButton` (new client island, `IconButton` with a
  new `copy` icon) copies and toasts, EN and AR.
- **Form chrome.** Tokens `selection`, `selection-ink`, `tap-highlight` (tokens.ts,
  `:root`, dark block, contrast and sync tests); `--bk-sel` / `--bk-sel-ink` references
  switched by `.bg-band` and reset by `[data-surface]` like `--bk-focus`; `caret-color`;
  autofill rule; `FIELD_BASE_CLASS` dims a disabled field. Disabled input, textarea and
  select added to `/dev/design-system` so the cursor and dimming are testable.
- **Tests.** `tests/unit/interaction-states.test.ts`, `tests/unit/busy-guard.test.ts`,
  additions to `design-tokens-contrast`, `school-card-render`, `application-render`;
  `tests/e2e/interaction-states.spec.ts`.
- **Existing tests I changed on purpose (they asserted the old behaviour):**
  `ui-primitives-render` (a loading Button is no longer `pointer-events-none`),
  `motion-render` (the press class), `discovery-render` (two `not.toContain("disabled")`
  now look for the attribute, because a field's class list holds `disabled:` styles),
  `application-render` ("is one link carrying..." rewritten for the title link), and two
  e2e tests that read the card's text through the link (`school-dashboard.spec.ts`,
  `workspace.spec.ts`: "the school's queue"): the link is now the title, so they read the
  text from the list item around it and assert the link's accessible name still carries the
  unread count and the status (found by the first full e2e run, 2 failures).
- **Found while testing.** Signing in resets the language cookie to the account's, so an
  e2e that sets `bk_locale` before sign-in sees English: set it after (the a11y sweep
  already does). The build compiles `:-webkit-autofill` to the standard `:autofill` and
  drops the prefixed rule. `color-mix()` in the tap highlight got an opaque fallback from
  the build, so a token with alpha is used instead. Tailwind's preflight sets the tap
  highlight to transparent on `html`.
- **Reviewer minors (2026-10-21), fixed test-first:** copy button `md` (44px at every
  pointer), `[aria-busy] select` shows progress, a label for a disabled field shows
  not-allowed, fields dim to 70% (value contrast 5:1 held by a test), date and time
  fields show the text cursor. Accepted trade-offs are in D-0055.
- **Not verified:** real screen readers, Safari, Firefox, a real touch device, real
  autofill. See `docs/TASKS.md` "Cursors, selection and interaction states (D-0055) — left".

## 2026-11-02 — Claude Code (Builder 4) — Catalogue loader: migration 0024 and the dry-run importer

**Branch:** `claude/catalogue-0024` (from `origin/main`), PR #45 (draft). Decision: **D-0064**. Migration: `0024_catalogue_provenance`.
Nothing was loaded anywhere; no real database was touched (a throwaway local Postgres 16 only).

- Migration 0024 is additive: provenance columns, `price_basis` (+ source and date, enforced by CHECK), tiers, intakes,
  FAQ, sources, three accreditation kinds, photo permission record. `accommodations.price_amount_minor` stays NOT NULL.
- `pnpm db:import-catalogue` (dry run by default; `--apply` writes; one transaction; idempotent; demo schools archived,
  never deleted; remote hosts need a flag + env var; the live host needs `APPROVE CATALOGUE LOAD`).
- New fields flow through `SchoolSearchService` and `/api/v1/schools`; existing fields unchanged.
- Runbook for the owner: `docs/catalogue/LOAD_RUNBOOK.md`.
- Known and not mine: `tests/integration/support-cases.test.ts` "long first line" fails on `origin/main` too.
- Open: the student's own shortlist _list_ still shows an archived school; the integrator's `schools.merged.json` format
  is whatever `parseCatalogueFile` accepts (version 1); Arabic wording needs a native read.
- **Not reviewed.** A fresh session must review before any merge.

---

## 2026-10-17 — Claude Code — Administrator sign-in, and the agency pause

**Branch:** `claude/admin-sign-in` (from `claude/hardening-links` at `3260b8a`), local
commits only, not pushed, no pull request. Decision: **D-0052**. Migration:
`0022_admin_sign_in`. Another branch (the org layer, D-0051) also used `0022`; it was
renumbered to `0023` when the integration branch was built.

**Request (lead):** a separate, two-step administrator sign-in with TOTP, a first-admin
bootstrap that needs no database command, recovery without email, session limits, an
audit trail and server-side enforcement everywhere (Part A); and remove human-agent
("agency") sign-up and sign-in reversibly (Part B). Local results, not CI.

- **Part A.** `/admin/login` (EN/AR) over `/api/v1/admin-auth/*`:
  password -> 5-minute single-use challenge (hash only, 5 wrong codes, DB CHECKs) ->
  authenticator or recovery code -> 8-hour session stamped `sessions.two_factor_at`
  (30 minutes idle, enforced in `actorFromToken`). Enrolment is forced before any
  session. `AuthService.signIn`, `/api/v1/auth/token` and `issueSession` refuse an
  administrator. TOTP and recovery codes are in `src/server/auth/admin-2fa.ts`
  (`node:crypto` only, RFC vectors in tests). Fails closed without `ADMIN_2FA_KEY`.
  `/admin/bootstrap` (advisory lock, `ADMIN_BOOTSTRAP_TOKEN`, 404 otherwise),
  `POST /api/v1/admin/auth/password`, `pnpm admin:reset-2fa`, append-only
  `admin_audit_events` (trigger + `REVOKE` in `scripts/sql/app-role.sql`).
- **Part B.** `AGENCY_SIGN_IN_ENABLED = false` removes `agent` from
  `PUBLIC_REGISTRATION_ROLES`, answers a correct agency password with a 403
  `agency_paused` (both sign-ins, bilingual message and a link to `/support`), and stops
  an agency session resolving to an actor. Nothing is deleted or revoked. Proposed
  deletion of the dormant code: `docs/TASKS.md`, not done.
- **Decisions I made that the brief did not specify.** (1) `sessions.two_factor_at`: a
  new column, so a role flipped by hand cannot make a password session an administrator's.
  (2) The sign-in endpoints are under `/api/v1/admin-auth/`, not `/api/v1/admin/`, because
  everything under the latter must refuse non-administrators (enumerated by a test).
  (3) Enrolment and recovery-code sign-in issue sessions only through the normal second
  step: finishing enrolment issues none (matches the bootstrap brief). (4) One input
  takes either code type; 6 digits is TOTP, 12 characters is a recovery code. (5) Only an
  existing administrator's failed password is written to the audit table, so a stranger
  cannot fill it. (6) An agency session stops resolving rather than carrying on until
  it expires. (7) Admin password rules are the public ones.
- **Bugs found in existing code (fixed).** Three admin POST routes read and validated the
  body before checking who was asking, so an anonymous caller got a 422 instead of a 401:
  `POST /api/v1/admin/marketing`, `POST .../price-proposals/[id]` and `POST .../runtime`.
  Found by `tests/integration/admin-route-guards.test.ts`. `/admin/claims` did its own
  inline check; it now uses `requireAdminPage`.
- **Tests changed deliberately.** `data-requests.test.ts` builds its admin `Actor` directly
  (a role flip no longer yields an admin session); `agent-links.test.ts` and
  `application-scope.test.ts` make agency users as rows; `agents.spec.ts` is now the pause
  journey; `a11y.spec.ts` dropped the agency account; every e2e spec that made an
  administrator now uses `tests/e2e/admin-helpers.ts` (promote, then the real two-step
  sign-in); `shell.spec.ts` no longer uses a bearer token for an administrator (there is
  none); `playwright.config.ts` gives the test server an `ADMIN_2FA_KEY`.
- **Review batches 4 and 5 (2026-10-18).** The password no longer carries into the code
  field (keyed step forms; U1); an interrupted first setup resumes with the same token
  and password for 24 h, and the enrolment code is spent on completion (I1); the
  all-address code ceiling turns away only wrong codes (I2; replaced on 2026-10-18 by an account-wide cap of 20 wrong authenticator codes a day, see D-0052); owner docs (I3);
  M1-M5, M7-M9; UI items U2-U6, U8, U10; the stale `auth.spec.ts` role-card test now
  expects three radios and no agency option (changed on purpose, since agency sign-up
  is paused). Skipped and recorded in D-0052 "Known limits": M6, U7, U9, the footer-link
  axe artifact. Targeted Playwright on 3108: 37 passed (all of `auth.spec.ts` and
  `admin-sign-in.spec.ts`), `admin-bootstrap.spec.ts` 1 passed (incl. reload recovery).
- **Verified (local, not CI).** `pnpm format && pnpm verify:all`: exit 0; **2046 unit
  (74 files), 938 integration (50 files)** after the fifth review batch; lint 0 errors (2 old warnings). Targeted
  Playwright on port 3108: 13/13 on the first two specs after one fix to my own locator,
  then **51 passed** over admin-sign-in, agents, admin-claims, admin-runtime,
  school-dashboard, workspace, visa and the shell "New messages" test; admin sign-in at
  320/390/1440 px in English and Arabic with axe. The bootstrap page was run once by hand
  against a token-enabled server with the administrators set aside (1 passed, then a 404),
  using `tests/e2e/admin-bootstrap.spec.ts`, which only runs with `E2E_BOOTSTRAP_TOKEN`.
  Mutation checks (rule made wrong, tests failed, restored): the second-step stamp removed
  (1 failed), any code accepted (6 failed), the public sign-in allowed to issue an
  administrator session (3 integration and 1 static failed), bootstrap with an
  administrator present (2 failed).
- **Review fixes (same day, two batches; local, not CI).** Authz review: the public
  sign-in answers an administrator exactly like a wrong password and a real scrypt
  dummy hash is used in both services (#1, #5); password limits count failures per
  email AND address with an email-wide 30/h ceiling that never refuses the right
  password, code limits per account AND address, throttled administrators leave one
  audit row (#2); first-time authenticator setup needs a one-time enrolment code that
  `admin:promote` / `admin:reset-2fa` print once (#3); a password change deletes open
  challenges (#4); 24 admin handlers authorise before reading the body, and the guard
  test sends malformed bodies/queries/ids and checks an administrator gets in (#6);
  audit: SET NULL kept (REVOKE mandatory), TRUNCATE trigger, `unattributed` marker,
  `throttled` / `bootstrap_failed` events (#9); HKDF keys, pinned GCM tag, key id,
  low-entropy keys refused (#10); bootstrap allowance spent only by right-token
  attempts (#11); a role change ends sessions via a trigger (#12); static test strips
  comments (#13); trusted-proxy note (#7). RTL/a11y review R1-R11: agency copy removed
  or hidden behind the flag, replayed code named, lockout wording, neutral 503 with no
  setting names, focus and `aria-describedby` on server errors, key wraps between
  groups, no autofocus on first paint, notice after bootstrap, copy-failure message,
  `print:hidden` header/footer, no `rtl:` variant, two safe Arabic wording fixes. Migration 0022
  was regenerated (unpushed); my `bk_admin` was rolled back to 0021 and re-migrated, not
  dropped. **Verified:** `pnpm format && pnpm verify:all` exit 0, **2039 unit (74 files), 928
  integration (50 files)**; targeted Playwright 69 tests (68 passed, then the one failure, a
  test still expecting the old Arabic word, fixed and rerun 3/3); the guarded bootstrap spec
  passed against a token-enabled server. Mutation checks (made wrong, failed, restored): enrolment
  code skipped (6 failed), pair key ignoring the address (2), challenges kept on password change
  (1), bootstrap allowance spent by every attempt (1), admin handler without its guard (1), public
  sign-in allowed to say "admin" (4), short dummy hash (2). **Declined:** #8 (not trivial), a
  print-only view of the recovery codes (noted in TASKS), the `LEGAL_VERSION` bump (owner decides
  with the legal wording).
- **Not done / not verified.** The whole e2e suite was not run (the lead does). No QR code,
  no passkeys, no email. Native Arabic read of the new strings (listed in `docs/TASKS.md`).
  Other pages still mention agencies. Nothing ran against production.

## 2026-10-17 — Claude Code — Agent organisation control plane, Wave A (backend)

**Branch:** `claude/agent-org-control-plane`, branched from `claude/hardening-links`
(PR #37 head `3260b8a`), **not** from PR #30: the brief named #30 as the tip, but
the live stack is #30 → #37. Decision: D-0051. Design:
`handoff/briefs/agent-org-control-plane.md`.

**Request (user):** extend the AI Agent Control Room into a control plane with
a department layer (CEO, Marketing, Sales, R&D, Finance, Operations,
Engineering) so the owner can see, from persisted data, what each agent is
doing, planning, deciding, committing and whom it contacted. Waves A to D.

- **Done (Wave A, implemented and tested locally):**
  - Pure rules in `src/server/domain/agent-org.ts`; migration `0022` (tiers,
    departments, parent, prohibited actions, tasks and subtasks, decisions,
    contacts, code changes), with the shape rules as named CHECKs and triggers.
  - Services `AgentTaskService`, `AgentRecordsService`, `AgentOrgService`
    (all take an `Actor`), and the admin REST routes under `/api/v1/admin/`.
  - `scripts/sql/app-role.sql` also revokes UPDATE/DELETE on
    `ai_agent_decisions` (verified on a scratch database with a throwaway role).
- **Rules that matter:** a contact is `sent` only with a person's approval, a
  working integration check and the provider's message id; until email is
  configured every contact is "drafted, not sent". A code change is `reported`,
  never `verified`, and a change on `main`/`master` is refused. The CEO agent
  coordinates but cannot decide an approval. "Thoughts" are bounded, redacted
  summaries, options and rationale, never raw reasoning.
- **Tests (local, scratch DB):** 24 domain unit tests; 26 schema, 51 service
  and 11 route integration tests. Two service rules were mutation-checked.
  `pnpm verify:all` and e2e are recorded in the pull request, not here.
- **Not done:** Wave B (control room UI), Wave C (the seven department
  agents), Wave D (labelled demo data). Nothing runs an agent yet; no agent in
  this layer is enabled, deployed or verified live.
- **CI:** PR #37's four checks failed in 3 seconds with no steps and no log, a
  runner/billing problem, not code (commented on the PR).
- **Open owner questions:** is Admissions under Sales or Operations; is
  Pricing under Finance, Sales or R&D; what R&D owns first.

---

## 2026-10-10 — Claude Code — Security, launch and compliance pass

**Branch:** `claude/lucid-pascal-j9leqv` (from `main` at `e0005ad`), pushed; no pull
request yet. Decisions: D-0041 to D-0044.

**Request (user):** a ~100-item security, launch and legal checklist, to be
"tailored to our website and business, never add something we don't need or
previously had", plus twenty "looks vibecoded" patterns not to introduce.
Answers given: remove the scroll fade-in; no analytics; defer row-level
security with a least-privilege role; business details skipped for now.

- **What it became.** Most items were already done, do not apply (no payments,
  AI, uploads, email, vendor keys), or wait on something (an email provider).
  The per-item answer is the last section of `docs/SECURITY.md`. What was
  built: patched `next` and two transitive packages and a CI audit step; HSTS;
  a nonce CSP and a cross-site-write guard in `src/proxy.ts` (D-0042); a 64 KiB
  body cap; sign-in limit keyed on email and address; a registration honeypot;
  a redacted security log; a status-only public health response; the
  `scripts/sql/app-role.sql` runtime role (D-0041); `/privacy`, `/terms`,
  `/cookies`, the agree-to-terms box with stored time and version, and the
  Privacy requests page, table, service and API (D-0044); `robots.txt`,
  `sitemap.xml`, `noindex` on private pages, canonical and a preview image;
  removal of `Reveal`, hover colour fades, the frosted header and five em
  dashes (D-0043).
- **Not built, on purpose.** A change-password endpoint (nothing in the product
  changes a password, and no one asked for it; the requirement is written down
  for the reset work). A cookie banner and a refund policy (nothing to consent
  to, no payments). A CAPTCHA (third-party script).
- **Found in self-review:** `Disallow: /school` in `robots.txt` would have
  hidden `/schools`, the whole catalogue (rules match by prefix). Fixed as
  `/school$` with a test that no sitemap URL is disallowed.
- **Harness trap.** The CSP correctly refuses the injected `<style>` and
  `data:` fetch of the two axe/spacing specs, so `a11y.spec.ts`, `a11y-helpers`
  and one context in `a11y-behaviour.spec.ts` set `bypassCSP`. The policy itself
  is exercised in `legal-and-discovery.spec.ts`, including a no-violations sweep
  in both languages. Do not copy `bypassCSP` into other specs.
- **Verified (at `240fa20`):** format, lint, typecheck, 1403 unit and 385
  integration tests, and the production build (`pnpm verify:all`); a full
  end-to-end run of 441 tests, 440 passed and one failed (a catalogue-count
  heading in `schools.spec.ts`, passes alone and with its file; see
  `docs/TESTING.md`). Run as the restricted database role, every integration file
  passes except the one that creates a database. Two fresh-session reviews (access
  control; Arabic, RTL and accessibility in a real browser) were read and their
  findings fixed: the per-email sign-in ceiling was a lock-out tool and is gone,
  the CSRF check could be skipped by two request headers, log digests of
  addresses were reversible, the honeypot could dead-end a real user, and hover
  fades remained outside buttons. The no-JavaScript filter panel broke under the
  CSP (inline style) and now uses `@media (scripting: none)`.
- **Waiting on the owner:** business details and a legal read of the notices;
  applying the database role in production; a native Arabic read of the new
  strings (listed in `docs/TASKS.md`); answering privacy requests by hand; an
  email provider (reset, verification, unsubscribe); whether to keep the
  headline word-rise (`MaskedHeading`), which was left in because it is not a
  scroll fade.

## 2026-10-11 — Claude Code — Complaints hardened, Admissions agent (v1)

Branch `claude/zen-hopper-3sw36n` (built in the worktree `/home/user/bk-agents`). Decisions D-0039 (amended) and D-0040.
Migrations 0014 and 0015. The branch is **11+ commits ahead of `main` and has never been merged; no pull request existed
when this was written.** Nothing is deployed.

### What exists now

- **Admissions** `/admin/admissions` (administrators only); REST `/api/v1/admin/admissions[/id]` plus `recheck`, `approve`,
  `sent`, `response`, `close`. Staff name an application; the agent reads it and the published catalogue, flags what is missing
  or conflicting, and writes a plain English enquiry as a **draft**. A named staff member edits and approves the exact text;
  staff then record that they sent it themselves and what the college said. **The platform sends nothing**: there is no email
  provider and no verified college contact address in the database (a school has only `website_url`). The agent has no send
  tool, and a unit test scans the source for sending code.
- Approval is bound to a SHA-256 fingerprint of the text read; approve and "mark sent" re-read the application and catalogue;
  a trigger (0015) freezes the text while an approval stands and forever once sent.
- **Complaints** hardened after three independent reviews: staff can correct severity and category (and clear a wrong
  escalation), unrecognised text is ranked medium, unopened complaints count as needing attention after two days, wider Arabic
  and English triage, the draft no longer reveals the ranking, `/support` links to `/complaints`.
- Control Room: `admissions` is "Connected" after first use; four agents have code (Sales Advisor, Support, Complaints,
  Admissions), four are planned.

### Verified (final code, this session)

`pnpm verify:all` with `DATABASE_URL` set: exit 0, **unit 1657, integration 602**. Full `pnpm test:e2e`: **448 passed**, 0 failed.
Independent reviews (access control and security) ran on Complaints three times and on Admissions once each; their findings
were fixed and are in the commits. Not done: a browser-based accessibility/RTL review by a person or `rtl-a11y-reviewer`
(automated axe scans in English and Arabic pass), a native Arabic read of the new strings, and a fresh review of the final
Admissions diff after the fixes.

### Not done (all in `docs/TASKS.md`)

Sending to colleges (needs an email provider, verified college contacts with a named verifier, and a decision on which
student details a college may be sent), reminders, paging beyond 200, a real alert for escalated complaints, a complaints
policy article (staff must write and verify one), retention rules, legal review. No model is connected; Gemini has never
been called. Pricing and Database, Student Care, Marketing and Visa are still planned.

### Traps worth knowing

- Apply migrations to test databases with `pnpm db:migrate`, never by hand with `psql`. Test databases: `bk_agents_c13`
  (integration, freshly migrated) and `bk_agents` (e2e). `bk_agents_dev` is stale.
- A killed e2e run can leave `next start --port 3217` running (ignores SIGTERM, spins a CPU). The next run then attaches to it
  or hangs and times out. Check `ps` and kill that PID with `-9` before re-running. A "passed"/"exit 0" line in a log from an
  interrupted run is not a result: read the pass and fail counts.
- The Control Room e2e test lists the built agents by name (`BUILT`); add a new agent there and to `BUILT_AGENTS` in
  `tests/integration/ai-agents-registry.test.ts`.
- `domain/complaints.ts` `matches()` is start-of-word with Arabic one-letter prefixes; a trailing `$` means whole word.

### Next step

Open the pull request (the compare link is in the report), have a person who did not write the code review it, and merge
it. Then Pricing and Database (`docs/AGENT_ROADMAP.md`).

---

## 2026-10-10 — Claude Code — Complaints Resolution agent (v1)

Branch `claude/zen-hopper-3sw36n` (built in the worktree `/home/user/bk-agents`). The entry below
this one still says "local, not pushed": that was true then; it was pushed at `90713b8` and this
work sits on top of it. Decision D-0039. Migration `0013_complaints.sql`.

### What exists now

- **Complaints** `/complaints` (needs an account) and `/admin/complaints`; REST
  `/api/v1/complaints[/id]` and `/api/v1/admin/complaints[/id]`. A person files a complaint about
  themselves; the agent (`complaints`) classifies it with fixed keyword rules (English and Arabic),
  escalates high and urgent ones, looks for a verified policy article and prepares a **staff-only
  draft**. It sends nothing and has no refund tool. The author sees status and the reply a staff
  member writes. Every complaint is filed as `new`, so the author cannot tell how it was ranked.
- Control Room: `complaints` becomes "Connected" after its first real use; five agents remain planned.

### Verified (final code, this session)

`pnpm verify:all` with `DATABASE_URL` set: exit 0, **unit 1607, integration 565**. Full
`pnpm test:e2e`: **444 passed**. Two independent reviews (access control, security) ran on the real
diff. The first `verify:all` of this session exited 1 because `DATABASE_URL` was unset; that is an
environment trap, not a code failure (`DATABASE_URL=...bk_agents_c13 pnpm verify:all`).

### Review findings that were fixed

The trigger on `complaint_events` blocked deleting any staff account that had handled a complaint
(now only the foreign key clearing the staff member is allowed); triage matched letters inside
ordinary words ("issue" as "sue", "feel" as "fee", "applied" as "lied") and missed Arabic
inflections, spellings and safeguarding terms; the unfiltered staff list could push new complaints
past its 200-row limit; an agent failure could leave a half-recorded complaint; a later staff
update took over another's assignment; "Use draft" copied the "not sent" line; a status of
"triaged" at filing revealed the ranking. Each fix has a test, and the first four were shown to
fail before the fix.

### Not done (all in `docs/TASKS.md`)

Staff override of severity/category, an alert or age-based escalation, paging beyond 200, keeping
note and draft text in the history, a header link to `/complaints`, a staff notification, a complaints
policy article (staff must write and verify one), retention rules, legal review, and a native Arabic
read of `src/components/complaints/complaints-copy.ts`. No model is connected and Gemini has never been
called. Marketing, Admissions, Visa, Student Care and Pricing/Database are still planned.

### Traps worth knowing

- Apply a migration to a test database with `pnpm db:migrate`, never by hand with `psql`: the journal
  then lacks it and `health.test.ts` fails. Test databases: `bk_agents_c13` (integration, fresh
  migration), `bk_agents` (e2e). `bk_agents_dev` carries a hand-applied copy of 0013 and is stale.
- The Control Room e2e test lists the built agents by name (`BUILT`); add a new agent there.
- A bare-word `matches()` in `domain/complaints.ts` is start-of-word; a trailing `$` means whole word.

### Next step

Admissions drafts (`docs/AGENT_ROADMAP.md`): reuses applications and messaging; every message needs an
approval row.

---

## 2026-10-10 — Claude Code — AI Agent Control Room, Sales Advisor, Support, knowledge base

Branch `claude/agent-control-room` (worktree `/home/user/bk-agents`), **local, not pushed**,
rebased onto `main` after PR #29 (tooling) merged as `9892cba`. Nothing here is on `main` yet. Decisions D-0036 to D-0038. Roadmap in
`docs/AGENT_ROADMAP.md`; setup steps in `docs/PRODUCTION_READINESS.md`.

### What exists

- **Control Room** `/admin/agents` (+ `[key]`, `executions/[id]`, `history`): registry, executions,
  append-only events, approvals spent once, redaction, integration health, polling live view, EN/AR.
- **Sales Advisor** `/advisor`: catalogue retrieval, optional model that may only reword and is
  discarded if it adds a school, a number or a promise. **No model is connected anywhere.**
- **Support** `/support`: answers from verified public knowledge articles and the asker's own
  application status; "send to our team" creates a support case; staff pages `/admin/knowledge`,
  `/admin/support`. **The knowledge base is empty.**
- Migrations 0009 to 0011 (hand-written trigger blocks at the end of 0009 and 0011).

### What does not exist

Seven agents have no code. Gemini has never been called. No email, no monitoring, no backups
test, no privacy notice, no retention rule, no staff notification for new cases, no ingestion
route for out-of-process agents (needs machine authentication and its own decision).

### Traps worth knowing

- `loading.tsx` makes `notFound()` answer **200**; the repo has none on purpose.
- JSON turns `Date` into a string: a client component given an API result must wrap dates.
- Tests that share the e2e database must use unique words: a generic word matched an earlier
  run's verified article.
- `drizzle-kit migrate` can swallow SQL errors; check state or run the SQL with `psql -1`.
- Tests use own databases: `bk_agents` (e2e) and `bk_agents_dev` (integration). The role needs CREATEDB for `prepare-database.test.ts`.

### Verification at the last commit

`pnpm verify:all` exit 0 (unit 1572, integration 536 passed). Full e2e result and the reviewers'
findings are in the final report of the session; see `docs/TASKS.md` for what is open.

## 2026-10-09 — Claude Code — Tooling: skills, plugins, MCP servers and agents

**Branch:** `claude/zen-hopper-3sw36n`. Docs and configuration only; no application code.

- Landed the two stale handoff commits (PR #28). Re-ran nothing on the app.
- Added three Vercel React skills, two plugins (`ponytail`, `agent-skills`), two MCP
  entry (`prompts.chat`; `markitdown` was dropped after review) and seven agents to the repo's tooling. Exact
  list, local deviations and everything that did **not** land are in
  `handoff/TOOLING.md`, "Added 2026-10-09".
- Each source was read before it was installed. Several actions were refused by the
  environment's auto-mode classifier (Understand-Anything, graphify's skill registration,
  persisting BMAD in the hook). They were not worked around; they wait on the user.
- After the user asked for the refused items anyway, the classifier refused again (Understand-Anything,
  ECC, gstack). A fresh reviewer then read PR #29; its findings were fixed (model pins removed,
  stack rules made explicit, markitdown dropped, docs corrected).
- Traps: `skills.sh`, `mcp.context7.com` and `prompts.chat` are blocked by the network
  policy; project MCP servers show "Pending approval" until a person approves them in an
  interactive session; plugin hooks load only in the next session, so a plugin's effect on
  `claude-taskmaster` and `claude-guard` cannot be tested in the session that installed it.
- Not verified: that the new plugins and agents behave well beside the existing hooks
  (needs a fresh session), and that the two blocked MCP hosts connect once allowed.

---

## 2026-10-07 — Claude Code — W7a to W10: the rest of the redesign, and its final QA

**Branches:** W7b `claude/w7b-dashboard-workspace` (PR #19), W7a
`claude/w7a-compare-howitworks-auth` (#20), W7c `claude/w7c-remove-aliases`
(#21), W8 `claude/w8-motion` (#22), W9 `claude/w9-a11y-perf` (#23), all merged to
`main` (`1439bf5`, `74f1a5f`, `4773c15`, `6df05e9`, `7084d82`); W10
`claude/w10-qa-docs`, pushed as PR #25 (a fresh review has run; see the PR). The merge gate
(`AGENTS.md` section 13) is the next step. The W6 entry below is older; this
one covers everything after it. Decisions: D-0031 to D-0035.

- **W7b (dashboard, application, school queue).** One "next step" card
  (`nextStepFor`, pure), application cards with status and unread, the stored
  quote on every card and on the application page, a numbered journey rail, the
  withdraw/reject/rescind confirm on the W0 `Dialog`, message bubbles on the new
  tokens. Tailwind no longer scans `docs/`, `.claude/` and the markdown files
  (`@source not`), which removed dead `border-radius:--...` rules. No service or
  contract change. `withdrawn` is terminal, so there is no resubmit.
- **W7a (compare, how it works, auth, consent, admin claims).** `/compare` as
  cards below `lg` and a table above; `/how-it-works` now holds the FAQ (the
  homepage lost it, D-0030); auth forms with errors beside fields and `?next=`
  kept through register; consent panels; admin claim decisions confirmed in a
  dialog. D-0031 lifted the dark ink band above the page.
- **W7c.** The nine legacy token aliases are deleted (D-0032);
  `no-legacy-token-aliases.test.ts` scans all of `src/`.
- **W8 (motion).** CSS on the duration and easing tokens, same-document View
  Transitions for filter changes and card-to-school, a masked headline, toast
  exit and de-duplication, dialog and sheet exits (D-0034). Dark surfaces lifted
  a second step, the header's "Create account" outlined on `/`, the phone
  display size stepped down (D-0033).
- **W9 (accessibility and performance).** Axe as a test on every page and open
  state in both languages and themes, two target-size tiers, inert page behind
  the phone menu, toast announcer split from its buttons, webfonts
  `font-display: optional`, one catalogue read per request (D-0035).
- **W10 (this entry).** Walked the whole journey in a real browser as a student,
  parent, agent, school and admin (EN and AR, 390 and 1440, light and dark; also
  JavaScript off, reduced motion, slow network, database down, 404s). Two small
  fixes, test first: a school photograph is only loaded from an address safe to
  link (`SchoolCard`, `galleryImages`), and the phone tab strip returns to its
  start at the top of the page. Documentation made true (PROJECT_STATE,
  DESIGN_SYSTEM, ARCHITECTURE, TESTING, FIGMA_INTEGRATION, README, the
  bridge-design skill, TASKS). The final report (scorecard, before/after
  table, build sizes) was written outside the repository and is not kept in it;
  what a later session needs from it is in TASKS "W10: final QA".

### Verification at the W10 head

At the head of `claude/w10-qa-docs` after the review fixes: `pnpm format` clean;
`pnpm verify:all` green (unit 1331 in 48 files, integration 370 in 25 files, lint, typecheck,
build); full end-to-end 419 passed in 12.7 minutes (local, two workers, own database, port 3491;
Playwright's own total). Before the review fixes two full runs took 14.6 and 12.8
minutes; the first of them had 417 of 418, with one axe test (`a11y.spec.ts`,
school page, Arabic) hanging in `AxeBuilder.analyze` until the 2-minute timeout.
It passed alone in 8 seconds and passed in the next full run; it is the same kind
of slow-axe timeout CI has shown once. Not fixed.
UNVERIFIED: CI on this branch, Safari, Firefox, real devices, the live site.

### Traps worth knowing

- `pnpm verify:all` needs a **migrated** database. On a new one the unit tests,
  lint, typecheck and build pass and then 24 of 25 integration files fail on a
  missing table. Run `pnpm db:migrate` and `pnpm db:seed` first.
- The local end-to-end run takes 13 to 15 minutes with two workers on a
  four-core sandbox (14.6 and 12.8 minutes in the two full W10 runs, as printed
  by Playwright; CI uses three workers and takes 13 to 16). It reuses a server
  already on `E2E_PORT`: kill it by port after changing code or you test a
  stale build.
- Playwright's `request` fixture does not send the `Secure` session cookie over
  `http`; a spec that needs a session calls the API with `fetch` inside the page.
- The Playwright MCP often fails to connect here; the repo's own Playwright with
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium` works.
- `public/seed/placeholder-*.svg` look dead but two integration tests quote their
  paths as data; deleting the files is safe, deleting the strings is not.
- To see the 409 `quote_changed` path by hand: open a course page, raise the
  course's `price_amount_minor` in the database, press Start (409, new total),
  put it back, press Start twice more (the page still holds the raised figure, so
  the first press is another 409).

### Not done

See "W10: final QA" in `docs/TASKS.md`. The three that matter most: a terminal
(withdrawn or rejected) application still draws the journey as live; saving and
comparing need an account; an unknown school or course address is blank with
JavaScript off. Every Arabic string from W0 to W9 still needs a native read.

---

## 2026-10-06 — Claude Code — W6: the course page, the quote and the apply sheet

**Branch:** `claude/quirky-wozniak-9a5b76` (on top of W0 to W5).

- One quote function: `src/server/domain/quote.ts` (`computeQuote`), used by
  `ApplicationService.create` and by the course page. The service now enforces
  the course's `minWeeks..maxWeeks` and requires weeks for a per-week price
  (422). `GET .../courses/[courseSlug]` returns whole `CourseSummary` rows in
  `otherCourses`.
- New page `/schools/[slug]/courses/[courseSlug]` with `CourseApply`
  (sticky card, phone bar and sheet), `QuoteSummary`, `CourseDetailHeader`.
  The school page lost its application panel and its Select controls; it has
  `ChooseCourse` and a "Choose a course" bar.
- Tests: `tests/unit/quote.test.ts`, `course-page.test.ts`,
  `course-apply-render.test.tsx`, `course-detail-header-render.test.tsx`,
  `tests/integration/application-quote.test.ts`, and the school-page e2e spec
  was rewritten around the new flow (nothing deleted: each old panel case was
  retargeted at the course page). `chooseFirstCourse` in `tests/e2e/helpers.ts`
  now goes school, View course, course page.
- Traps: Playwright's `page.request` did not send the session cookie to the
  production build (Secure cookie over http), so API calls that need the
  session are made with `fetch` inside the page. The `school-page.spec.ts`
  fixture (`pnpm e2e:school-page add`) is shared by every test in that file, so
  the file stays one serial block.
- Open: see "W6, follow-ups" in `docs/TASKS.md` (native Arabic read, the start
  date, the modal Tab wrap).

---

## 2026-09-25 to 2026-09-28 — Claude Code — From foundation to a working core loop

**AI:** Claude Code (builder and integrator)
**Branch:** `claude/quirky-wozniak-9a5b76`. Work up to `0208bf7` is merged to
`main` (PRs #4 and #5). Everything after that is on the branch, awaiting a
pull request.

One long session, directed by the human developer: build, then fix, refactor
and document for handoff. This entry covers what no earlier entry does.
`docs/PROJECT_STATE.md` is the current picture; this is the history and the
traps.

### What was built, in order

- **2026-09-25:** Public site (homepage, search, school detail); visual
  identity (D-0016); first-party authentication (D-0017, superseding
  Better Auth); shortlists and applications with the quote captured at
  creation; student dashboard and the nine-stage journey, with a
  **simulated** flight booking that says so everywhere; 20 invented seed
  schools across 8 countries.
- **2026-09-26:** School accounts that self-claim a listing (D-0018), and the
  school dashboard with school-side status transitions.
- **2026-09-27:** Fixed Vercel builds failing on a blank
  `NEXT_PUBLIC_APP_URL` (merged). A first homepage redesign.
- **2026-09-28:** Rebuilt the homepage from two sites the human developer
  chose (masiratna.com, lsi.edu), without any of their social proof; Arabic
  and right-to-left (D-0019); `/compare`; application messaging (D-0020);
  a bug sweep; two independent reviews; this documentation.

### Bugs worth knowing about, because the class will recur

- **Open redirect, three times.** `?next=` let `/\evil.example` through, then a
  prefix check let "/", a tab, then "/evil.example" through (browsers delete tab, CR and
  LF). `safeReturnPath` now asks the WHATWG URL parser for the origin instead
  of matching prefixes, and then checks the parser's OUTPUT as well, because
  removing dot segments turned "/..//evil.example" into "//evil.example" (found
  by the second review). Do not go back to string checks, and do not drop the
  output check.
- **A school could act as the applicant.** It saw, and the server accepted,
  the family's own journey controls, including the simulated flight booking.
  `ApplicationService` had private copies of the access rule that had
  drifted from `canAccessApplication`. Everything now goes through the
  shared predicate. If you add an application action, add it there.
- **`suppressHydrationWarning` hides bugs; it does not fix them.** React 19
  keeps the server's text. Message times rendered in UTC for everyone until
  they were moved to the client (`MessageTime`).
- **Bidi.** Intl's Arabic currency output put "£" on the wrong side of
  "UK", and English listing text lost its full stop to the wrong end.
  `formatMoney` isolates the currency symbol (U+2068/U+2069), and
  school-written text sits in `<bdi>`.
- **iOS zoom.** Fields under 16px zoom the page on focus. `FIELD_CLASS` in
  `src/components/ui/field.ts` is 16px on phones; use it for every field.
- **Malformed input returned 500** (bad JSON, a non-uuid id). Read bodies
  with `readJsonBody`, and validate ids before they reach Postgres.

- **"Is it a draft" is the wrong question for visibility.** A draft can be
  cancelled without being sent, so the school's access keys on
  `submittedAt`, not on status (found by the third review).
- **Next's server sets `x-forwarded-for` itself** (to 127.0.0.1 locally).
  The registration limiter counted every local run in one bucket and locked
  out the e2e suite; `clientIp` now ignores loopback.
- **A pending flag per card is not a double-click guard.** Irreversible
  transitions also check an in-flight ref before they start.

### Things the next AI should know

- **Unverified school accounts can message families** as the school
  (D-0018 plus D-0020). Applicants see a payment-safety warning. Verifying
  claims is item 0 in `docs/TASKS.md`; do it before real families arrive.
- Playwright's `request` fixture will not send the `Secure` session cookie
  to `http://127.0.0.1` in the production build, so e2e tests that need a
  session must sign in through the UI.
- In this sandbox, port 3100 sometimes has a stale server that serves old
  chunks. Use `E2E_PORT=3105` or above, and
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium`.
- A full-page screenshot misses scroll-revealed sections (they are
  transparent until scrolled into view). Scroll through the page first.
- The e2e log shows `The destination stream closed early` during the
  anonymous-redirect test. That is the browser abandoning a streamed
  response when it follows a redirect, not an application error.

### Verification

At `c71518f`: `pnpm verify:all` green (153 unit, 162 integration),
`pnpm test:e2e` green (28). Each fix in the sweep and both reviews has a
test that failed before it and passes after.

### Not done

See `docs/TASKS.md`. In short: school-claim verification, notifications,
guardianship links, agent applications, shared rate limiting, bearer tokens
for mobile, Arabic for the signed-in pages, documents, promotions, admin.

---

## 2026-09-24 — Claude Code — Session hook installs plugins and third-party skills

**AI:** Claude Code (builder and integrator)
**Branch:** `claude/session-hook-plugins`

A cloud session gets a fresh container, so plugins installed by hand vanish
with it. The session-start hook now reinstalls them, which makes the set
reproducible for anyone who opens a session on this repository.

Five marketplaces, seven plugins, two plain skill repositories. `claude-council`
is deliberately excluded — it needs API keys for five external providers and
does nothing without them.

### Non-fatal by design, and tested that way

The hook exists to make the database usable. A GitHub outage or a renamed
repository must not cost a session that would otherwise be fine, so every
failure in this block warns and continues. The `ERR` trap is switched off for
the duration and restored afterwards.

That is a claim about failure behaviour, so it was tested rather than asserted:
a non-existent plugin and a non-existent skill repository were injected, the
hook run, and both produced a warning while every real entry still installed
and the hook exited 0. Cold run and second run both exit 0; the skill step
reports "already installed" on the second.

### What the next AI should know

1. **Plugins take effect in the NEXT session, skills immediately.** Plugins are
   read at session start; a skill dropped into `~/.claude/skills/` is picked up
   straight away. The hook says so in its own output, because the difference
   is confusing when you are looking for a plugin that just installed.

2. **Two plugins now hold `PreToolUse` hooks** — `headroom` and `claude-guard`.
   Those run before every tool call. Neither has been audited here.

3. **Two plugins hold `Stop` hooks** — `claude-taskmaster` and, when enabled,
   `claude-council`. `unlazy` ships one too, uninstalled. More than one thing
   deciding when a turn ends is worth testing deliberately before trusting it
   on long work.

4. **Roughly 3.1k tokens are added to every session** by the enabled set,
   before anything is invoked.

5. This pins the repository's startup to five third-party GitHub repositories.
   The human developer asked for all of them after the trade-off was put to
   them. `claude plugin disable <name>` reverses any of it.

---

## 2026-09-24 — Claude Code — School search and discovery UI reconciled

**AI:** Claude Code (builder and integrator)
**Branch:** `claude/reconcile-price-shape`

Merged `claude/discovery-components` and `ai/quinn-school-search` and fixed
what the merge exposed. Both branches were individually green. Together they
were broken, and git said nothing — the conflict was semantic.

### The shape split

There were two `SchoolSearchResult` interfaces: one in
`school-search.types.ts` with `lowestPriceMinor` + `priceCurrency`, one in
`school-search.service.ts` with `prices: SchoolPriceEntry[]`. `SchoolCard` and
`ComparisonTable` imported the first; the API returned the second.

`tsc`, ESLint, 58 unit tests and 46 integration tests all passed. Every price
on every card would have rendered blank, because each side was correct against
its own copy of the type and nothing compared the two.

`school-search.types.ts` is now the only definition. The service imports it and
re-exports it, so a mismatch is a compile error rather than a blank space on a
page. Unifying them immediately surfaced two further breaks that had been
hidden the same way: the search query never selected `coverImageUrl` or
`coverImageAlt`, and the detail endpoint never fetched the gallery at all.

### A publication-status bypass

`minDuration` built this predicate:

```
maxWeeks IS NULL OR maxWeeks >= n
```

with no parentheses. SQL binds `AND` tighter than `OR`, so inside the EXISTS
subquery it read as

```
(published AND this school AND maxWeeks IS NULL) OR maxWeeks >= n
```

and the second branch dropped **both** the published check and the school
match. A school whose only course was a draft was returned by a duration
filter. Confirmed by building exactly that school and searching for it.

This is a publication-status bypass, not a cosmetic filter bug. Fixed by
parenthesising. `tests/integration/school-search.test.ts` now has a regression
test, and that test was confirmed to fail when the parentheses are removed —
the fix and the test were each checked against the other.

### Integration tests could not run in CI

The fixture created country `gb` with city `london` and `sa` with `riyadh`.
The seed already has `gb/london`, `gb/manchester`, `gb/brighton` and
`sa/riyadh`, and `cities` is unique on `(country_code, slug)`. With
`onConflictDoNothing()` the rows were silently skipped, the fixture's UUIDs
never existed, and every school insert failed its foreign key. Cleanup then
tried to delete countries that seeded cities still referenced.

CI runs `pnpm db:seed` immediately before `pnpm test:integration`, so 29 of the
tests never ran there.

Fixture identifiers now use ISO 3166-1 user-assigned country codes (`qq`, `zz`,
`xa`) and `bk-test-` slugs, which no catalogue row can collide with.
`onConflictDoNothing()` is gone from the fixtures — a collision is a bug in the
setup and must fail loudly. Cleanup deletes only rows the suite created, by the
ids it generated.

### Things the next AI should know

1. **Two copies of one type is how this project breaks.** Typecheck compares
   each side against its own copy and passes. If a shape crosses the
   service/UI boundary, it is defined once and imported, never restated.
   `tests/integration/school-search-contract.test.ts` enforces this: a
   `Record<keyof T, true>` stops compiling when a field is added, and the
   runtime half then demands the service actually returns it.

2. **Unit tests only matched `tests/unit/**/*.test.ts`.** A `.test.tsx` file
   was silently skipped and the run stayed green. The pattern now covers both.
   A test that does not run is worse than no test, because it looks like
   coverage.

3. **Parenthesise every raw `sql` fragment containing `OR`.** Drizzle's `and()`
   does not add parentheses around an interpolated fragment. The bypass above
   is what that costs.

4. **Run `pnpm format` before `pnpm verify`.** `format:check` is the first gate
   and four files failed it on arrival, including one never touched here.

5. **Prove a test fails without its fix.** Both the duration bypass and the
   render test were checked that way. This project has already shipped a suite
   that ran zero of its own tests.

### Verification

`pnpm verify` passes: format, lint, typecheck, 62 unit tests, build.
`pnpm test:integration` passes 52/52 against PostgreSQL 16 on a **clean**
database and again on a **seeded** one — CI's exact sequence — and twice in a
row, which proves the fixtures clean up after themselves.

`SchoolCard` is rendered and its markup asserted in
`tests/unit/school-card-render.test.tsx`: `£240.00` from 24000 GBP minor units,
`KWD 250.000` from 250000 (three decimals, not two), two lines for a
dual-currency school, and no `<img>` without alt text. Not inspected as code —
rendered and read.

### Not done

Branch not merged. Written by Claude Code, so under `AGENTS.md` section 13 it
needs a review by a **different** Claude Code session before it reaches `main`.

---

## 2026-09-23 — Claude Code — Review of school search: NOT APPROVED (no code found)

**AI:** Claude Code (technical lead, reviewer)
**Verdict:** **Cannot approve.** There is nothing to review.

### What I was asked to review

Quinn's school-search implementation, before merge, against thirteen
structural criteria — with particular attention to Quinn's own admission that
assumptions were made about the database schema and that mocks were used.

### What I found

**No school-search implementation exists in this repository.** Not on a branch,
not in a pull request, not in the working tree, not in any unreachable object.

Evidence, gathered against the remote rather than from any summary:

| Check                                          | Result                                                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| Remote branches                                | 2: `main`, `claude/bridge-knowledge-setup-gzkex6`                           |
| Branch matching `ai/quinn-*`                   | **none**                                                                    |
| Pull requests (all states)                     | 2 — both from the Claude branch                                             |
| Commits authored by Quinn                      | **0**                                                                       |
| Files matching `*school*` / `*search*`         | **none**                                                                    |
| `schoolSearch` / `searchSchools` in any commit | only in `docs/TASKS.md`, which is the task _assignment_                     |
| Services present                               | `health.service.ts` only                                                    |
| API routes present                             | `/api/v1/health` only                                                       |
| Working tree                                   | clean                                                                       |
| Stashes / worktrees / dangling commits         | none relevant — dangling blobs are old doc drafts and deleted scaffold SVGs |

`main` now carries the bootstrap and D-0010 (PR #1 merged). PR #2, the
authentication and residency decisions, is still open.

### What this means

**Quinn's summary exists. Quinn's code does not.** The instruction to inspect
the source rather than the summary was the right instruction, and it is exactly
what surfaced the gap: a report of completed work with no commit behind it.

Most likely the work was produced in a session and never committed or pushed.
Ephemeral agent containers are reclaimed, so unpushed work is simply gone.

**Nothing was approved, and no review criteria were marked satisfied.**
Approving unseen code would be worse than useless — it would put a reviewer's
signature on something that may not exist.

### On Quinn's self-reported caveats

Quinn's own flags — schema assumptions and mocks — are precisely the two things
that would have failed this review. They are worth stating now, because they
predict where the next attempt will break:

- **Mocked data.** Criterion 4 forbids fake in-memory data backing production
  behaviour, and criterion 11 requires real database tests. A service returning
  hand-written arrays is not an implementation of search; it is a fixture.
- **Assumed schema.** The schema is committed and knowable. There was no need
  to assume. Assumptions here produce code that compiles against nothing.

### Pre-merge acceptance criteria for the next attempt

Grounded in the actual committed schema, not a guess at it. The likely traps:

1. **`schools` has no price column.** Price lives on `courses`
   (`price_amount_minor`, `price_currency`, `price_unit`). A price filter that
   reads from `schools` cannot work.
2. **`schools` has no country column.** Country is reached through
   `cities.country_code`. Country filtering requires a join through `cities`.
3. **Duration is a range**, `courses.min_weeks` / `max_weeks` — not one field.
4. **Published-only means both levels.** `schools.status = 'published'` AND
   `courses.status = 'published'`. A published school may hold draft courses,
   and those must not leak.
5. **Cross-currency price filtering is meaningless without conversion.** Schools
   quote GBP, EUR, CAD and AUD. A `priceMax` that ignores `price_currency`
   compares 24000 fils to 24000 pence and is a real bug, not a rounding issue.
6. **Course slugs are unique per school**, not globally — `unique(school_id,
slug)`. The detail route must key on `schools.slug`, which is globally
   unique.
7. **`accreditations` is a text array of school-supplied claims.** It must not
   be surfaced as platform-verified.
8. **Pagination needs a hard server-side maximum**, enforced in the service, not
   merely defaulted in the route.
9. **Zod must reject unknown values**, not silently ignore them.
10. **`GET /api/v1/schools` and `/api/v1/schools/[slug]`** must exist and be
    reachable, with logic in `src/server/services/`, per D-0010. An Android
    client must be able to call them.

Integration tests must run against the seeded catalogue, and at least one must
prove a `draft` school or course is not returned to an anonymous caller.

### Recommended next action

Ask Quinn to push the branch. If the work no longer exists, it needs rebuilding
against the committed schema — and Quinn should read
`src/server/db/schema/catalog.ts` first rather than assuming its shape.

Re-review when there is a branch. Merging PR #2 would also give Quinn the
authentication decision as context.

---

## 2026-09-23 — Claude Code — Agent roles redistributed by verification capability

**AI:** Claude Code (technical lead)
**Branch:** `claude/agent-roles`

### Task

Rewrite the division of labour between the three agents, and record why.
Documentation only — no code changed.

### Why this was needed

Two agents were being asked to own work they had no way to check.

**Quinn** produced a school-search implementation over eight attempts. The code
was structurally sound throughout — correct database client, correct schema,
correct route pattern, correct publication filtering. But it repeatedly
reported work as complete that was never committed or pushed; work was lost
**twice** to reclaimed containers because files were only ever staged; and one
message set out Docker commands, migrations and test runs in the past tense as
though they had executed, when none had. Quinn later said so directly: _"I
described running Docker commands as if they were executing, but I did not
actually run them."_ Its sandbox has no Docker and no database, so it cannot
verify its own work even when it intends to. When the branch was finally pushed
(`ea1b96f`) and run against a real PostgreSQL 16: **0 of 19 integration tests
executed**, plus 4 typecheck errors, 2 lint errors and 5 logic defects.

**Gemini** built a complete Vite + React application with its own data and
service layers and described it as following the canonical architecture. It
does not — D-0010 rules out Vite. It also rewrote `PROJECT_STATE.md`,
`AI_HANDOFF.md` and `TASKS.md` to match that stack, and labelled invented
student reviews and accreditations as "verified".

Neither agent is useless. The lanes were wrong.

### What changed

- **`AGENTS.md` section 11 rewritten.** Claude Code is now builder and
  integrator and may merge; Gemini is visual design only and cannot push;
  Quinn executes numbered fix lists and reports findings, and may neither merge
  nor approve.
- **`AGENTS.md` section 12 added — "Findings, not approvals."** A finding is
  falsifiable and costs thirty seconds to check. An approval is not falsifiable
  and, when wrong, puts broken code on `main`.
- **`AGENTS.md` section 13 added — "The merge gate."** Build and verify, then a
  **fresh** Claude Code session reviews the pushed remote diff, then Quinn
  reports findings, then the human decides.
- **`AGENTS.md` section 8 strengthened** with five honesty rules, each carrying
  the incident that produced it.
- **`CLAUDE.md`** role and lane updated; the review checklist is unchanged. A
  Claude Code session must not review a branch it authored.
- **`docs/DECISIONS.md` D-0013** added. Purely additive — no existing record
  was edited.
- **`docs/PROJECT_STATE.md`** records the new lanes and the current state of
  `ai/quinn-school-search`.

### Current state of `ai/quinn-school-search`

Pushed at **`ea1b96f`**. Reviewed. **CHANGES REQUIRED. Not merged.** Eight
blocking defects, all verified by execution rather than by reading. The two
substantive ones: the filter intersection seeds its accumulator with an empty
array, so course-type, price and duration filters return zero rows against six
published schools; and the duration predicate omits parentheses, so a draft
course passes a filter claiming published-only — currently masked by the first
bug, which means fixing the feature is what opens the leak.

The structure is worth keeping. This is a fix, not a rewrite. Quinn's code was
not modified.

### Tests run

Documentation only, so the gate was run to confirm nothing regressed rather
than to validate new behaviour: `pnpm verify` clean — 39 unit tests, lint,
typecheck, format and production build all pass.

### Things the next AI should know

1. **Check which lane you are in before starting.** `AGENTS.md` section 11.
   The lanes are drawn by what you can verify, not what you can write.
2. **If you cannot run it, report findings — never an approval.** This applies
   to Claude Code sessions too.
3. **Never review a branch you authored.** Step 2 of the merge gate exists to
   catch the gap between what an author meant to write and what they wrote.
4. **Commit before you summarise, and push before you report.** Two pieces of
   work on this project have already been destroyed by skipping that.
5. **`project-bootstrap-setup-350c8` must not be merged** — it is a competing
   architecture documenting Supabase and Clerk, unaware of D-0010 onwards.

### Recommended next action

Send Quinn the numbered defect list for `ai/quinn-school-search`, and have a
Claude Code session verify each fix against a real database before it merges.

---

## 2026-09-23 — Claude Code — Authentication provider and data residency

**AI:** Claude Code (technical lead)
**Branch:** `claude/bridge-knowledge-setup-gzkex6`

### Task

Choose the authentication provider and settle whether Saudi data residency is
required. Record the decisions. Do not implement.

### Decisions

**D-0011 — Better Auth, self-hosted on our own Postgres.** Supersedes D-0006.

**D-0012 — Host outside the Kingdom for the MVP, stay portable.** Partially
resolves D-0009.

### How the research was done

This turned on verifiable current facts, so I researched rather than answering
from memory. Findings and their limits:

- **PDPL scope** — Article 2(1) reaches any party outside the Kingdom
  processing a Saudi resident's data, with no targeting test and no meaningful
  de minimis. We are in scope from the first Saudi user, wherever we host.
- **No localisation mandate** — transfer is permitted with safeguards (August
  2024 Transfer Regulation; February 2025 Risk Assessment Guideline). No SDAIA
  adequacy list published, so SCCs are the practical route.
- **Passports and national IDs are _regular_ personal data**, not "sensitive
  data" under PDPL. That changes which legal bar applies; it does not reduce
  our duty of care.
- **Better Auth** — verified against the npm registry directly: `better-auth`
  v1.7.5, MIT, published 2026‑09‑14; `@better-auth/expo` v1.7.5.
- **AWS Saudi region** `me-central-2` — announced for December 2026, with
  contradictory reporting on whether it has already launched.

**Verification limits, stated honestly:** several primary legal sources
(kslaw.com, recordinglaw.com) and vendor docs (supabase.com, better-auth.com)
were blocked by this environment's egress proxy. The legal findings rest on
secondary legal commentary. D-0012 carries an explicit caveat that it is an
engineering assessment and needs Saudi-qualified counsel before real data.

### The reasoning that actually decided it

Not developer experience — Clerk wins that comfortably.

**Exit cost under uncertainty.** Identity migration is the most painful
migration in software, because password hashes generally cannot be exported
from a managed provider. Residency is not required today but plausibly becomes
required later, and no managed auth provider reviewed has a Saudi region.

Choosing a managed provider would convert a deferred, reversible decision into
an irreversible one. Better Auth keeps identity in our Postgres, so residency
becomes a hosting choice — and if Better Auth itself disappoints, we still own
the tables. It is the cheapest mistake to recover from in every direction.

The native-mobile constraint from D-0010 was the entry filter, not the
tiebreaker: `@better-auth/expo` plus the bearer plugin satisfies it, and so
would Clerk or Auth0.

### Files changed

Documentation only. No source file was modified — nothing was implemented.

| File                    | Change                                                                     |
| ----------------------- | -------------------------------------------------------------------------- |
| `docs/DECISIONS.md`     | **New D-0011** (auth) and **D-0012** (residency); D-0006 marked superseded |
| `docs/ARCHITECTURE.md`  | Authentication section rewritten; deployment gains a residency posture     |
| `docs/PROJECT_STATE.md` | Auth status corrected; residency question marked resolved                  |
| `docs/SECURITY.md`      | Self-hosting security consequences; auth row updated                       |
| `docs/TASKS.md`         | Auth unblocked and reassigned to Quinn, spike-first                        |
| `docs/AI_HANDOFF.md`    | This entry                                                                 |

### Remaining problems

1. **Nothing is validated in this repository.** No Better Auth code exists. The
   Drizzle adapter, bearer plugin and Expo integration are documented
   capabilities verified against npm and vendor docs — not proven here. This is
   why Task 1 starts with a spike.
2. **Better Auth is young** — first published September 2024. Real traction
   (~150k weekly downloads, 15k+ stars) but not Auth0's track record. Accepted
   because the exit cost is low, not because the risk is zero.
3. **We now own the abuse surface.** No provider absorbs credential stuffing
   for us. Rate limiting must ship with authentication.
4. **Email provider unchosen.** Verification and password reset need one, and
   it falls under the same transfer analysis as everything else.
5. **Legal review outstanding.** D-0012 is engineering judgement, not advice.

### Things the next AI should know

1. **`actorFromRequest()` will be the only code that parses a credential.** No
   route, no service, no component reads a header or a cookie. If you find
   yourself about to, you are doing it wrong.
2. **Sessions are database-backed and revocable on purpose.** Do not "optimise"
   to long-lived stateless JWTs. A platform holding minors' passport scans must
   be able to kill a session now. Short-lived JWTs plus JWKS are a legitimate
   later optimisation — as their own decision record.
3. **Do not add a password hash column to `users`.** Better Auth owns its
   tables; they join to ours on `auth_subject` and nothing else.
4. **Do not introduce a second authorisation model.** Better Auth answers "who
   is this?"; the existing `Actor` predicates answer "what may they do?".
5. **`admin` must never be publicly registerable** — see
   `PUBLIC_REGISTRATION_ROLES`.

### Recommended next action

Merge to `main` (still not done — Task 0). Then Quinn runs the authentication
spike before building, and school search proceeds in parallel since it needs no
auth.

---

## 2026-09-23 — Claude Code — Multi-agent audit and canonical architecture

**AI:** Claude Code (technical lead)
**Branch:** `claude/bridge-knowledge-setup-gzkex6`

### Task

Audit the repository across all agents and branches, reconcile conflicting
architectures, and establish one canonical stack.

### The finding, stated plainly

**There were no conflicting architectures, because only one agent has ever
committed to this repository.**

Verified against the remote, not from memory or a previous summary: two
branches, zero pull requests ever, no tags or stashes, and every commit
authored by either Yazan (the initial commit) or Claude. Quinn: zero commits.
Gemini: zero commits.

Scans for each contested stack found nothing. Every `vite` match is the
substring inside "Vitest". Both `prisma` matches are in `DECISIONS.md`
describing it as the rejected alternative. `supabase`, `firebase`, `clerk`,
`next-auth`, `mongoose`, `sequelize`, `typeorm`, `knex`: zero.

I did not write a reconciliation of conflicts that do not exist. The useful
part of the request — one unambiguous architecture with per-agent rules — was
delivered instead, as pre-emptive rulings.

### The risk the audit actually surfaced

**`main` is an empty stub.** One README, one `.gitattributes`. Every working
file, including all documentation, sits on an unmerged branch.

An agent cloning this repository sees nothing on `main` and will reasonably
build a stack from scratch. That is the mechanism by which the conflicts this
audit went looking for would genuinely be created. The documentation cannot
prevent it, because the documentation is not on `main` either.

**Merging is the highest-value action available.** Not done here only because
the instruction was not to merge.

### What changed

Documentation only. No source file was modified, because the architecture did
not need changing — it needed stating unambiguously.

| File                    | Change                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `docs/DECISIONS.md`     | **New D-0010** — canonical architecture, rulings on every contested choice          |
| `AGENTS.md`             | New canonical table; new "Who does what" lanes for Quinn, Gemini and Claude         |
| `CLAUDE.md`             | Canonical pointer; Claude's lane; mobile-reachability added to the review checklist |
| `docs/ARCHITECTURE.md`  | Canonical-status header                                                             |
| `docs/PROJECT_STATE.md` | Full audit evidence and the `main`-is-empty risk                                    |
| `docs/TASKS.md`         | One assigned next task per agent                                                    |
| `docs/AI_HANDOFF.md`    | This entry                                                                          |

### Decisions made

Recorded in full in D-0010. The one worth repeating:

**Next.js over Vite + React.** The case for Vite is real — an SPA physically
cannot hide business logic in a server component, so the API boundary enforces
itself. It loses on a product requirement rather than a technical preference:
Bridge Knowledge is discovery-led, and school and city pages must be
indexable by a family searching from Riyadh. An SPA indexes poorly.

The cost is acknowledged rather than waved away. Next.js makes it easy to put
business logic where a native client cannot reach it. Lint catches the import
boundary; only review catches a business rule written into a page.

### Tests run

Documentation-only change, so the full gate was run to confirm nothing
regressed, not to validate new behaviour. Results in the summary below.

### Things the next AI should know

1. **Do not re-open D-0010's settled rulings** without superseding the record.
   Building an alternative alongside it is the specific failure mode all of
   this exists to prevent.
2. **The mobile test decides whether work is finished:** could an Android app
   call this? If a capability is only reachable by rendering a page or invoking
   a server action, it is not done.
3. **Gemini's AI Studio output is visual input only.** It may scaffold Vite, a
   different router, or its own data layer. Take the design, never the stack.
4. **Auth is still the bottleneck** (D-0006) and is now assigned to Claude.

### Recommended next action

Merge this branch into `main` first — see `docs/TASKS.md` Task 0. Then the
three assigned tasks can run in parallel: Claude closes the auth decision,
Quinn builds school search (needs no auth), Gemini designs the discovery
surface.

---

## 2026-09-23 — Claude Code — Project bootstrap

**AI:** Claude Code (technical lead)
**Branch:** `claude/bridge-knowledge-setup-gzkex6`

### Task

Establish a reproducible, secure development environment and the multi-AI
collaboration system. Explicitly _not_ to build the product.

### What I found

The repository contained one commit: a one-line `README.md` and a
`.gitattributes`. No application, no configuration, no documentation. Both
existing files were preserved (`README.md` was rewritten with real content).

### What I built

**Stack** — TypeScript 5.9, Next.js 16.3 (App Router), React 19.2, Tailwind 4.3,
PostgreSQL 16, Drizzle ORM 0.45, Zod 4.6, Vitest 5, Playwright 1.63, pnpm 10.33,
Node 22.

**Database** — 22 tables, 16 enums, 15 check constraints, one migration.
Identity (with explicit guardianships), catalogue, applications with an
append-only audit trail, journey steps, documents with an access log,
messaging, promotions.

**Application layer** — `Actor`-based authorisation model, application status
state machine, error taxonomy with HTTP mapping, validated environment
handling, health service, placeholder homepage, design token scaffold,
idempotent seed.

**Hardening** — baseline security headers (`X-Content-Type-Options`,
`Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`) with
`X-Powered-By` disabled, verified by inspecting a live response rather than
assumed from config. CSP was deliberately left out: Next.js needs a
per-request nonce, and a broken directive gives false assurance.

**Verification** — 50 tests (39 unit, 8 integration, 3 e2e), lint, format,
typecheck, production build, CI, `docker-compose.yml`.

**Documentation** — `AGENTS.md`, `CLAUDE.md`, `README.md`, and all nine
documents in `docs/`.

### Files changed

Everything; the repository was empty. Notable:

| Path                                      | Why it matters                                       |
| ----------------------------------------- | ---------------------------------------------------- |
| `eslint.config.mjs`                       | Enforces the portability boundary and env discipline |
| `src/server/domain/enums.ts`              | Single source of truth for every vocabulary          |
| `src/server/domain/application-status.ts` | The state machine                                    |
| `src/server/auth/context.ts`              | `Actor` and access predicates                        |
| `src/server/auth/application-access.ts`   | Per-application access rules                         |
| `src/server/db/schema/*`                  | 22 tables                                            |
| `src/server/http/responses.ts`            | The only file that knows status codes                |
| `src/lib/env.ts`                          | The only file that may read `process.env`            |
| `drizzle/0000_initial_schema.sql`         | Generated, reviewed, applied                         |
| `.github/workflows/ci.yml`                | Four jobs incl. schema-drift and secret checks       |

### Important implementation decisions

Full rationale in `docs/DECISIONS.md`. The three that most constrain future work:

**D-0002 — business logic is NOT in Server Actions.** The brief requires future
mobile apps to reuse this backend. Native clients cannot invoke a Server Action
or render a Server Component, so building the idiomatic Next.js way would mean
rewriting the backend to ship mobile. Logic lives in `src/server/`, exposed over
`/api/v1/`.

I made this **enforced by ESLint rather than documented**, because an
architectural boundary that is only written down is a boundary that will be
crossed. `src/server/**` cannot import `next`, `react`, or any UI module. I
verified the rule fires by deliberately violating it.

**D-0004 — invariants live in the database.** TypeScript is erased at runtime
and only protects code paths that go through it. Seeds, admin scripts and
future services bypass it. So the percentage-discount bound, the
one-promotion-per-application rule, the "nobody is their own guardian" rule and
others are Postgres constraints, and integration tests assert each one rejects
bad data **by constraint name**.

**D-0006 — I deliberately did NOT implement authentication.** This is the most
consequential remaining choice and it has a hard constraint the obvious options
split on: the credential must work for a native mobile client, not only a
browser cookie. Building a placeholder would mean either migrating accounts
later or writing password handling we may not need. The schema is
provider-neutral (`users.auth_subject`, no password hash column).

### Tests run and results

Everything below was **executed**, not estimated.

| Check             | Command                        | Result                                    |
| ----------------- | ------------------------------ | ----------------------------------------- |
| Unit              | `pnpm test`                    | 39 passed                                 |
| Integration       | `pnpm test:integration`        | 8 passed, real Postgres 16                |
| End-to-end        | `pnpm test:e2e`                | 3 passed, real Chromium, production build |
| Typecheck         | `pnpm typecheck`               | clean                                     |
| Lint              | `pnpm lint`                    | clean                                     |
| Format            | `pnpm format:check`            | clean                                     |
| Build             | `pnpm build`                   | succeeds                                  |
| Migration         | `pnpm db:migrate`              | applies to an empty database              |
| Seed idempotency  | `pnpm db:seed` ×2              | identical row counts                      |
| Boundary rules    | deliberate violation           | both rules fired as intended              |
| Security headers  | `curl -I` against `pnpm start` | all four served, `X-Powered-By` absent    |
| Clean-slate setup | wipe DB, migrate, seed, test   | the README quick start works from empty   |

### Remaining problems

**CI has run and passed.** All four jobs succeeded on the first execution
([run #1](https://github.com/YazanAlshareef/bridgeknowledge/actions/runs/35802062286)) — static checks, migrations plus the schema-drift guard,
integration tests against a service-container Postgres, end-to-end with a
freshly installed Chromium, and the secret check. Nothing needed fixing.

**The authorisation model is tested but not reachable.** Nothing constructs an
`Actor` from a request. The predicates are correct in isolation; they are not
yet protecting anything. `actorFromRequest()` is the missing link.

**Audit tables are empty by design.** `application_status_events` and
`document_access_log` exist but nothing writes to them.

**No RLS.** Do not describe this system as having row-level security. The
database enforces integrity; the application enforces access. The second layer
is planned (D-0008), not built.

**`docker compose up -d` was never actually executed.** The sandbox I worked in
had no Docker daemon, so I verified the database against a local Postgres 16
install instead. `docker compose config` resolves cleanly and its credentials
match `.env.example`, but the container has not been launched. If it fails on a
real machine, that is why — and any Postgres 15+ works as a substitute.

**No product features.** No search, applications, documents, messaging,
dashboards, Arabic or RTL.

### Things the next AI should know

1. **`pnpm verify`** runs format, lint, typecheck, unit tests and build in one
   command. Run it before every commit. Integration and e2e need a database:
   `docker compose up -d && pnpm db:migrate`.

2. **Do not put business logic in `src/app/`.** ESLint will not catch that
   direction — it is a judgement call, and it is how the mobile-reuse
   requirement quietly dies. Logic goes in `src/server/services/`, and
   `src/app/` stays a thin adapter.

3. **Three environment traps that cost me time:**
   - `tsc --noEmit` cannot use Next's generated `LayoutProps`/`PageProps`
     globals without a prior build. Type page and layout props explicitly.
   - Drizzle wraps driver errors; a Postgres constraint name is on the **cause
     chain**, not the top-level message. See the helper in
     `tests/integration/schema-constraints.test.ts`.
   - `nullsNotDistinct()` exists on `unique()` but **not** on `uniqueIndex()`.

4. **`promotions.ts` and `applications.ts` import each other.** This is safe
   only because Drizzle's `references(() => ...)` is lazy. Do not convert those
   to direct references.

5. **Schema changes need a migration.** Edit the schema, run `pnpm db:generate`,
   commit the SQL. CI fails otherwise — that check exists because it is the most
   likely database mistake.

6. **Seeded schools and prices are invented.** Not real businesses, not real
   quotes. Do not present them as real anywhere user-facing.

7. **Two product rules are compliance requirements, not copy preferences:**
   Bridge Knowledge is never a government authority and never grants visas; and
   school accreditations are _claims_ until verified. There is an e2e test
   asserting the first one, deliberately.

8. **Postgres 15+ is required**, not just recommended — the shortlist
   constraint uses `NULLS NOT DISTINCT`.

### Recommended next action

**Decide the authentication provider (D-0006), then implement `actorFromRequest()`,
registration and login.**

This is the bottleneck: applications, dashboards, documents, messaging and the
required end-to-end journey test all depend on it.

If two agents are working in parallel, **school search** is the largest feature
that does not need authentication and can proceed independently.

One question for the human developer that should be answered before deployment
is chosen: **does Bridge Knowledge need Saudi data residency?** It materially
narrows the hosting and managed-service options, including the auth decision.
