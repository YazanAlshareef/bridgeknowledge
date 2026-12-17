# Improvement log

A ranked, evidence-based backlog of small improvements to BridgeKnowledge, worked one
short cycle at a time. Started 2026-11-16 from `main` at `8fc2357`.

## How this log works

Each cycle has four steps. **PLAN** audits the code read-only, records baseline numbers and
ranks the backlog; it picks the top three items. **DO** implements those items in a worktree,
test first where a test is missing, one coherent commit per item. **CHECK** runs the quality
gates and has a fresh session (not the one that wrote the change) read the actual diff.
**ACT** records what happened in "Cycle history", merges only when `AGENTS.md` section 13 is
met, and re-ranks the backlog for the next cycle.

Every backlog item has an ID (IMP-nnn), the issue, evidence you can open (file:line at the
commit above), the impact, an effort (S/M/L), a risk (low/med/high) and a status. An item
that `docs/TASKS.md` already tracks is not re-listed unless there is new evidence. Nothing here
is based on a guess or on a docs claim alone; where a point could not be verified it says so.

## Baseline metrics

Taken in the plan worktree on branch `docs/improvement-log` (based on `main` at `8fc2357`),
Node and pnpm as pinned by the repository (`pnpm@10.33.0`).

| Metric                      | Result                                            | Command                                          |
| --------------------------- | ------------------------------------------------- | ------------------------------------------------ |
| Install                     | exit 0 (done in 8.7 s), no upgrade                | `pnpm install --frozen-lockfile`                 |
| Lint                        | **0 errors, 2 warnings** (exit 0)                 | `pnpm lint`                                      |
| Typecheck                   | clean, exit 0                                     | `pnpm typecheck`                                 |
| Unit tests                  | **3128 passed, 0 failed, 3128 total** (119 files) | `pnpm test`                                      |
| Production dependency audit | "No known vulnerabilities found" (0 at any level) | `pnpm audit --prod --audit-level=low`            |
| Outdated packages           | 14 listed (exit 1 is normal for `pnpm outdated`)  | `pnpm outdated`                                  |
| CI for `main` (`8fc2357`)   | run 534 `success` (read from GitHub Actions)      | GitHub: workflow runs of `ci.yml`, branch `main` |
| Integration, e2e, build     | **not run** (need a database or are excluded)     | not run by this cycle                            |

The two lint warnings are both `no-console`: `tests/e2e/fixtures/care-fixture.ts:57` and
`tests/e2e/fixtures/price-fixture.ts:47`.

Outdated (current to latest): `next` 16.4.1 to 16.4.6, `eslint-config-next` 16.4.1 to 16.4.6,
`react` and `react-dom` 19.2.8 to 19.3.1, `drizzle-orm` 0.45.3 to 0.45.4, `tailwindcss` and
`@tailwindcss/postcss` 4.3.3 to 4.3.5, `vitest` and `@vitest/coverage-v8` 5.0.1 to 5.1.0,
`@playwright/test` 1.63.0 to 1.65.1, `@axe-core/playwright` 4.13.0 to 4.14.0, `prettier`
3.9.8 to 3.10.1, `dotenv` 18.0.3 to 18.0.10; major jumps `eslint` 9 to 10, `typescript` 5.9.3
to 7.0.2, `postgres` 3.4.9 to 4.1.1, `@types/node` 20 to 26.

File counts: 506 files under `src/` (501 `.ts` or `.tsx`, about 77,600 lines); 95 `route.ts`
files under `src/app/api`; 46 files in `src/server/services/`; 70 files under `src/` start
with `"use client"`; `tests/unit` 119 test files run by Vitest (3128 tests); `tests/integration`
65 files; `tests/e2e` specs present (not counted or run).

## Backlog

Ranked by value for the effort and risk. "Tracked" means `docs/TASKS.md` already holds it.

| ID      | Issue                                                                                                                                                                                                                                                                                                                             | Evidence                                                                                                                                                                                                                                                                                                                                                                                      | Impact                                                                                                                                        | Effort | Risk | Status                                   |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---- | ---------------------------------------- |
| IMP-001 | Four exported symbols have no caller, no test and no doc mention: `assertCanAccessApplication`, `sessionHashesMatch`, `priceUnitLabel`, `AccreditationLine`. Two are in security code (an unused authorisation assertion; an unused constant-time compare).                                                                       | `src/server/auth/application-access.ts:82`; `src/server/auth/session-token.ts:51`; `src/components/discovery/catalog-labels.ts:84` (its table `PRICE_UNIT_LABELS` at `:55` is used only by it); `src/components/discovery/meta-line.tsx:64`. `grep -rnw` over `src tests scripts docs` finds only the definitions.                                                                            | Dead security helpers invite a future caller to use the wrong one; fewer lines to review.                                                     | S      | low  | open                                     |
| IMP-002 | Identical `escapeLike` exists twice, once private in school search and once exported from the agent services. Neither has a direct unit test (only an integration test of search covers it).                                                                                                                                      | `src/server/services/school-search.service.ts:279` and `src/server/services/ai-agent-shared.ts:152` (same regex); used at `school-search.service.ts:339`, `price-proposal.service.ts:95`, `project-blocker.service.ts:116`, `knowledge.service.ts:243` and `:306`, `ai-agent-execution.service.ts:1018`; integration coverage only in `tests/integration/school-search-ordering.test.ts:148`. | A fix to LIKE escaping must be made twice; user input reaches `ILIKE` in both places.                                                         | S      | low  | open                                     |
| IMP-003 | `lowestPerCurrencyAndUnit`, the money logic behind every school card price (lowest per currency and unit, ladder minimum), has no direct unit test; no unit test imports `school-search.service` at all.                                                                                                                          | `src/server/services/school-search.service.ts:232`; `grep -rln "school-search.service" tests/unit` returns nothing. It is pure and already exported. Related price behaviour is covered only by database tests such as `tests/integration/school-search-price-unit.test.ts`.                                                                                                                  | A price regression would be caught only by CI's database job; the function is pure and cheap to pin.                                          | S      | low  | open                                     |
| IMP-004 | No automated dependency updates: `.github/` holds only `workflows/`; nothing in `docs/` mentions Dependabot or Renovate. 14 packages are behind, including `next` (5 patch releases) and `drizzle-orm`.                                                                                                                           | `ls .github` shows only `workflows`; `pnpm outdated` output above. CI audits production dependencies at `--audit-level=high` (`.github/workflows/ci.yml:49`). Whether the `next` patches fix security issues was not checked.                                                                                                                                                                 | Patches arrive only when someone remembers; `pnpm audit` is clean today but only runs on pushes.                                              | S      | low  | open                                     |
| IMP-005 | Five separate constant-time comparison helpers, one of them dead (IMP-001): a char loop, two hash-then-compare wrappers, and two direct `timingSafeEqual` wrappers with different length handling. (Direct `timingSafeEqual` calls in `admin-2fa.ts:116` and `password.ts:147` are verification code, not counted.)               | `src/server/domain/agent-runtime.ts:141` (`safeEqual`, used by `src/app/api/v1/internal/worker/tick/route.ts:47`); `src/server/auth/admin-2fa.ts:329` (`sameHash`); `src/server/services/admin-auth.service.ts:235` (`sameSecret`); `src/server/auth/session-token.ts:51`; `src/server/http/access-gate.ts:59-62` (`sameCode`).                                                               | Security-critical code that is hard to audit as one thing; no defect found in any of the five.                                                | M      | med  | open                                     |
| IMP-006 | Reference generator `newReference()` is copied five times; three copies (admissions, complaint, support-case) use `byte % 30` over a 30-character alphabet, which is slightly biased (256 is not a multiple of 30); marketing uses `byte % 32` over a 32-character alphabet (no bias) and `agent-task` uses unbiased `randomInt`. | `src/server/services/admissions.service.ts:110`; `complaint.service.ts:99`; `support-case.service.ts:72`; `marketing.service.ts:88`; `agent-task.service.ts:97`. Shape asserted at `tests/integration/complaints.test.ts:90`. Whether any reference is used as a credential was not checked.                                                                                                  | Duplication, and a small uneven spread of IDs (not shown to be exploitable).                                                                  | M      | low  | open                                     |
| IMP-007 | Two `no-console` lint warnings keep `pnpm lint` from being clean; the e2e fixtures print JSON to stdout on purpose, and the other fixtures use `console.error`, which is allowed.                                                                                                                                                 | `tests/e2e/fixtures/care-fixture.ts:57`, `tests/e2e/fixtures/price-fixture.ts:47`; rule at `eslint.config.mjs:37`.                                                                                                                                                                                                                                                                            | Noise hides a future real warning.                                                                                                            | S      | low  | open                                     |
| IMP-008 | `schools.name` search is `ILIKE '%x%'`; no btree index can serve it and no trigram index or `pg_trgm` appears in the schema or migrations. `docs/TASKS.md:952` says every filter column is indexed; the name filter is the exception.                                                                                             | `src/server/services/school-search.service.ts:339`; index list in `src/server/db/schema/catalog.ts` (lines 131 and 162 are the only `schools` indexes); `grep -rn trgm drizzle src/server/db` is empty. The catalogue is 42 schools, so no slowness today.                                                                                                                                    | Sequential scan on name search once the catalogue grows.                                                                                      | M      | med  | open (new evidence against TASKS.md:952) |
| IMP-009 | Helpers shared by every in-process agent service and the contact-sync module have no test that names them: `parseOrFail`, `assertUuid`, `requireNotStopped`, `findAgentByKey`, and `settleContactsForApproval`, `cancelContactApproval`, `withdrawContact`, `withdrawOpenContactsForTasks`.                                       | `src/server/services/ai-agent-shared.ts:54,147` and others; `src/server/services/agent-contact-sync.ts:13,50,73,106`. Search for each name in `tests/` finds nothing. They are exercised only through approval flows in `tests/integration/ai-agents-approvals.test.ts`, with branch coverage unknown.                                                                                        | Failure paths (for example a withdrawn contact) may be untested; needs a coverage run with a database to say.                                 | M      | low  | open                                     |
| IMP-010 | Very large modules: four services over 1,300 lines and several large client components.                                                                                                                                                                                                                                           | `src/server/services/admin-auth.service.ts` 1450 lines; `ai-agent-execution.service.ts` 1420; `school-search.service.ts` 1331; `src/components/journey/JourneyTimeline.tsx` 1102 (`"use client"` at line 1); `CourseApply.tsx` 754; `src/components/admin/agents/track/agent-track.tsx` 606.                                                                                                  | Review and merge-conflict cost; client components of this size are candidates for splitting, but bundle size was not measured (no build run). | L      | med  | open                                     |
| IMP-011 | Slow-path writes happen one row at a time in loops: lease recovery updates one job per iteration, abandoned-execution cleanup awaits one call per job, and the catalogue import deletes stale FAQs and sources row by row.                                                                                                        | `src/server/services/agent-jobs.service.ts:535` (loop with `await db().update`); `src/server/services/agent-worker.service.ts:132-140`; `src/server/services/catalogue-import.service.ts:654-655` and `:684-685`. Batch size not checked.                                                                                                                                                     | Small today (rare paths, small data); a growing backlog would lengthen a worker tick (60 s cap, `tick/route.ts`).                             | M      | med  | open                                     |
| IMP-012 | The documented test counts are stale and there is no current headline number: `PROJECT_STATE.md` reports 2164 and 1331 unit tests; `pnpm test` runs 3128 in 119 files today.                                                                                                                                                      | `docs/PROJECT_STATE.md:45` ("2164 unit, 1090 integration"), `docs/PROJECT_STATE.md:272` ("1331 unit (48 files)"); baseline above.                                                                                                                                                                                                                                                             | A reader cannot tell what "green" means now.                                                                                                  | S      | low  | open                                     |
| IMP-013 | Two admin audit helpers are exported and used in three services but have no test that calls them directly.                                                                                                                                                                                                                        | `src/server/services/admin-audit.ts:21` (`recordAdminAudit`) and `:54` (`recordThrottledOnce`); covered only inside `tests/integration/admin-auth.test.ts` (for example `:1620`). Confirmed to exist indirectly; no unit test.                                                                                                                                                                | Low: the indirect integration test pins the visible behaviour.                                                                                | S      | low  | open                                     |
| IMP-014 | Address-safety checks for catalogue URLs live in `src/components/` and the API returns raw values.                                                                                                                                                                                                                                | `docs/TASKS.md:1043` already describes this; I re-confirmed that `src/components/discovery/school-sections.ts:27,162` holds the check.                                                                                                                                                                                                                                                        | Native clients get unfiltered values.                                                                                                         | M      | med  | already tracked in TASKS.md              |
| IMP-015 | Unfiltered `/schools` document is large (124 KB RSC payload for 20 cards).                                                                                                                                                                                                                                                        | `docs/TASKS.md:1046`; bundle work earlier is in `docs/TASKS.md:952`. Not re-measured (no build).                                                                                                                                                                                                                                                                                              | Slower first view on slow networks.                                                                                                           | M      | low  | already tracked in TASKS.md              |
| IMP-016 | `readJsonBody` ignores Content-Type; CSRF protection rests on SameSite=Lax plus the Origin check in `src/proxy.ts`.                                                                                                                                                                                                               | `docs/TASKS.md:298`; `src/server/http/responses.ts:60`, `src/proxy.ts:89-106` read and consistent with that note. A 64 KiB body cap exists at `responses.ts:72`.                                                                                                                                                                                                                              | Defence in depth only.                                                                                                                        | S      | low  | already tracked in TASKS.md              |
| IMP-019 | Seasonal estimates are not labelled on accommodation cards, the school header "from" price, the saved-schools list, the mobile sticky bar and the advisor result. Only course prices show "(estimate)" today.                                                                                                                     | The only `(estimate)` label in `src` is `src/components/school/PriceLine.tsx:19`. Components to check: `SavedSchools.tsx`, `SchoolPageSections.tsx` (sticky bar), `AdvisorResultView.tsx`, plus the accommodation card and header "from" price.                                                                                                                                               | Severity: Low. Why: a reader may take a seasonal estimate for a fixed price.                                                                  | S      | low  | open                                     |
| IMP-020 | The e2e test at `tests/e2e/interaction-states.spec.ts:322` is not a random flake. The labels above the price min/max boxes (`range-inputs.tsx`) never get the not-allowed cursor, because `globals.css` has no selector for that shape. The test passes or fails depending on hydration timing.                                   | `src/components/discovery/FilterForm.tsx` and `src/app/dev/design-system/page.tsx` use `range-inputs`; `src/app/globals.css:547` is the only `cursor: not-allowed` rule shown by grep in the range area; the spec at `:322`.                                                                                                                                                                  | Severity: Low. Why: a timing-dependent test hides real regressions and gives false red builds. Fix: CSS selector, plus wait for hydration.    | S      | low  | open                                     |
| IMP-021 | Wording "we do not verify accreditations" still appears, but the school page now says where a register was checked. Owner to ask the lawyer about `legal-copy.ts`. The rows in `docs/ARABIC_LAWYER_REVIEW.md` that quote the old homepage promise and the old FAQ question are stale.                                             | `src/components/legal/legal-copy.ts:250` (lawyer-owned); `src/components/how-it-works/how-it-works-copy.ts:77`; `src/components/discovery/search-copy.ts:126`; `src/components/advisor/advisor-copy.ts:104`; `docs/ARABIC_LAWYER_REVIEW.md` rows to be located by search for the old wording.                                                                                                 | Severity: Low. Why: public copy and the product now say different things about what is checked.                                               | S      | low  | owner to ask lawyer                      |
| IMP-022 | Two raw `<a target="_blank">` links have no "opens in a new tab" note in either language.                                                                                                                                                                                                                                         | `src/components/visa/VisaForm.tsx:176`; `src/components/support/SupportAnswerView.tsx:69`.                                                                                                                                                                                                                                                                                                    | Severity: Low. Why: screen reader and sighted users are not told a link opens a new tab.                                                      | S      | low  | open                                     |
| IMP-023 | CI runs `pnpm audit --prod --audit-level=high`, so a moderate advisory such as the Next.js one is never flagged. Only Next's build-time check caught it. Consider `--audit-level=moderate`.                                                                                                                                       | `.github/workflows/ci.yml:49`.                                                                                                                                                                                                                                                                                                                                                                | Severity: Low. Why: moderate advisories pass CI silently. Owner decision: it may turn CI red.                                                 | S      | low  | owner decision                           |
| IMP-024 | Registration-type accreditation rows (for example NZQA and ELT Council Malta) are stored as kind `quality` and shown with a neutral label. Consider keeping them as `registration` in the data. Importer change; needs a strong-model review.                                                                                     | `scripts/merge-catalogue.ts` (the mapping that turns a `registration` entry into `quality` when VERIFIED with a register URL, comment at `:206-209`); `src/components/legal/legal-copy.ts` note at `:163`.                                                                                                                                                                                    | Severity: Low. Why: the stored kind does not match what a registration is, so labels and filters can mislead.                                 | M      | med  | open, needs strong-model review          |
| IMP-025 | The legacy `accreditations` list holds only verified names, but cards, the advisor and the comparison label it "the school lists". That under-claims and is imprecise.                                                                                                                                                            | `src/components/discovery/` and `src/components/advisor/` (card, advisor and comparison labels; exact lines to be recorded when fixed). Found in the cycle 2 accreditation review.                                                                                                                                                                                                            | Severity: Low. Why: the label does not match what the list contains.                                                                          | S      | low  | open                                     |

### Checked and found clean

These came back with nothing to report, so they are not backlog items:

- **Physical-direction CSS** (`ml-`, `mr-`, `pl-`, `pr-`, `text-left`, `text-right`, `left-N`,
  `right-N`, `border-l/r`, `rounded-l/r`, `float-left/right`) in `src/**/*.tsx` and `*.css`: zero
  matches.
- **Production dependency audit**: no known vulnerabilities.
- **Unsafe patterns** in `src/`: no `dangerouslySetInnerHTML`, `eval` or `new Function`; no `as any`,
  `@ts-ignore` or `@ts-expect-error`; ten `eslint-disable` lines, all on narrow `react-hooks` or
  `no-img-element` rules.
- **Public endpoints**: the three unauthenticated AI routes use `limitPublic`
  (`src/server/http/public-limit.ts`); sign-in, registration, messaging, complaints, support and
  admin sign-in use `consumeAttempt`. The worker route compares its secret in constant time
  (`src/app/api/v1/internal/worker/tick/route.ts:47`).
- **Security headers** are set in `next.config.ts` and a per-request CSP in `src/proxy.ts`.
- **Skipped tests**: only `describe.skipIf`/`test.skip` guarded by environment (`tests/unit/agency-paused-copy.test.tsx:15`, several e2e).

## This cycle: top 3

Chosen because each is small, safe, independent of the others and keeps behaviour unchanged.

1. **IMP-001, remove the four dead exports.** It deletes unused security and UI helpers
   with zero callers, shrinks the review surface and cannot change behaviour.
   _Proof:_ re-run `grep -rnw` for each name (zero results anywhere in `src tests scripts docs`),
   then `pnpm typecheck`, `pnpm lint` and `pnpm test` unchanged at 3128 passed (the existing unit
   suite is the characterization; no new test is needed because nothing is called). Also delete
   `PRICE_UNIT_LABELS` only if no other use appears after removing `priceUnitLabel`.
2. **IMP-002, one shared `escapeLike`.** It removes a duplicated security-relevant helper
   that sits in front of user input to `ILIKE`. _Proof, test first:_ add a unit test
   (for example `tests/unit/escape-like.test.ts`) that pins the current behaviour on the
   existing implementation: `%`, `_` and `\` are each prefixed by a backslash, a backslash
   is escaped before the others (`\%` becomes `\\\%`), plain text is unchanged. Run it green
   against `ai-agent-shared.ts:152` first, then point `school-search.service.ts` at the one
   copy (keeping it in `src/server/`, no `next` or `react` import) and show the test still
   passes. The database search test `tests/integration/school-search-ordering.test.ts:148`
   cannot run in the DO worktree without Postgres, so it must be named as pending CI and
   not reported as passed.
3. **IMP-003, characterization test for `lowestPerCurrencyAndUnit`.** It adds a safety net around the
   code that produces displayed prices, with no production change. _Proof:_ a new unit test
   (for example `tests/unit/school-price-lines.test.ts`) imports the existing export and asserts:
   lowest amount is chosen per currency and unit separately; a ladder tier below the list price
   wins; two currencies never merge; ordering follows `comparePriceEntries`; `tierRange` and
   `basis` are carried. `db()` is lazy (`src/server/db/client.ts:34`) and other unit tests already
   import services, so no database should be needed; if the import fails without
   `DATABASE_URL`, report that instead of working around it. Expected outcome: new tests pass
   against unchanged code.

Reserve if one of the three is blocked: IMP-007 (an ESLint override for
`tests/e2e/fixtures/**`, proof is `pnpm lint` reporting 0 warnings with the same 3128 tests).
IMP-004 needs a repository-settings decision and is left for the owner.

## Cycle history

The Status column in the backlog table is the state at PLAN time; this section is where status
changes are recorded.

### Cycle 1, 2026-11-16 (PLAN on `main` at `8fc2357`, DO on `main` at `ec6a049`)

Built by three builder agents in separate worktrees (test first where a test was missing), then each
branch was checked by a separate agent that did not write it (read the diff, re-ran lint, typecheck and
the unit tests, recomputed expectations by hand). **Nothing is merged.** Every item still needs the fresh-session review that
`AGENTS.md` section 13 requires before merge.

| Item                                                          | Result                                                 | Branch and PR                                                                                                                                   | Checks (local unless stated)                                                                                                                                                                                                                                  |
| ------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IMP-007, silence two intentional `no-console` warnings        | **PASS**                                               | `cycle1/imp-007-lint-fixtures`, PR #64, `9686916` (2 comment lines; the care fixture's comment was reworded after review, first head `8d8e7e6`) | lint 0 errors and **0 warnings** (was 2); typecheck clean; 3130 unit tests. CI on GitHub for #64: static, secrets, migrations and integration **success**; end-to-end was still running when this was written.                                                |
| IMP-002, one shared `escapeLike`                              | **PASS**                                               | `cycle1/imp-002-escape-like`, PR #65, `977cb3e` (+41, -18, with 11 new unit tests written first)                                                | lint 0 errors, 2 existing warnings; typecheck clean; 3141 unit tests. CI on GitHub for #65: static, secrets, migrations and **integration (the Postgres search tests) success**; end-to-end still running.                                                    |
| IMP-003, characterization test for `lowestPerCurrencyAndUnit` | **Back to backlog** (failed its check twice, narrowly) | `cycle1/imp-003-price-lines-test`, commits `50075ac` and `5779410`, **local only, not pushed, no PR**                                           | 3144 unit tests pass; lint and typecheck clean. The check failed because a case that pins behaviour the code's own comment contradicts lacked the `characterization: current behaviour` marker (first at :77-82, fixed once; then the same shape at :88-104). |
| IMP-001, remove four unused exports                           | **Held, needs the owner's approval**                   | not started                                                                                                                                     | Deleting code needs the owner's yes. Evidence re-checked: each of the four names has exactly one hit, its own definition.                                                                                                                                     |

**Metrics before and after** (unit tests, lint, typecheck; no integration or e2e run locally): lint warnings 2 to 0 on the IMP-007
branch; unit tests 3130 on `main` at `ec6a049`, 3141 on the IMP-002 branch, 3144 on the unpushed IMP-003 branch; typecheck clean;
production dependency audit "No known vulnerabilities found" (PLAN baseline). Integration and e2e: only CI has run them.

**Merged to main:** PR #62 as `90f0abc` (SECURITY.md names the real method), PR #65 as `ef7bd45` (IMP-002), PR #63 as `884cb11` (component, deployment, ER, class and state diagrams), PR #66 as `b1321d0` (this log and the cycle 1 record), and PR #64 as `8c13027` (IMP-007). CI was green on each exact commit. The table above shows the branch heads; the merge commits are the ones listed here.

**What remains on IMP-003:** one more case (`school-price-lines.test.ts`, "carries the winning course's basis and tier range", lines
88-104) has the same shape as the marked one and needs the same marker, **and the owner should decide what a card's tier range should
show**: today `tierRange` is built from the ladder tiers only, so for list price 30000 with tiers 22000 and 26000 the lowest price is
22000 but the range tops out at 26000, below the list price. The `tierRangeOf` doc and the `SchoolPriceEntry.tierRange` doc support
"tiers only"; the comment at `school-search.service.ts:246-247` says the list price is the top of the ladder. Not a defect found, a
question about intent. The unreachable "unknown unit sorts first" case is blocked by the database: `price_unit` is a Postgres enum.

**New backlog items from this cycle**

| ID      | Issue                                                                                                                                                                                         | Evidence                                                                                                                                             | Effort | Risk | Status         |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---- | -------------- |
| IMP-017 | Intent of the price card's tier range is undocumented: the range ignores the list price, which the code comment calls the top of the ladder.                                                  | `src/server/services/school-search.service.ts:213-222` and `:246-247`; `src/server/services/school-search.types.ts` (the `tierRange` doc).           | S      | low  | owner decision |
| IMP-018 | After IMP-002, public catalogue search imports a LIKE helper from `ai-agent-shared`, an agent module. A neutral module (for example `sql-like.ts`) would keep the dependency direction clean. | `src/server/services/school-search.service.ts` (the import); five importers of `escapeLike` in `src/server/services/`. One-line change per importer. | S      | low  | open           |

**Lessons**

1. A characterization test that pins behaviour the code's own comment contradicts must carry the `characterization: current behaviour`
   marker. It was missed twice in one file, once per builder pass, and caught each time only by the checker. **Proposed rule for
   `CLAUDE.md` (not added; the owner decides):** "A characterization test whose assertion contradicts a code comment or a type doc is marked
   `// characterization: current behaviour, see report`, and the contradiction is reported, not fixed in the same change."
2. The independent checkers earned their keep: both a real finding on IMP-003 and a clean bill on IMP-002 and IMP-007 came from agents that
   re-ran the gates and recomputed expectations instead of trusting the builder's report.
3. A usage-limit interruption lost unsaved agent work (only one of five files survived). Long drafting tasks should write their file early.

**Next cycle, proposed order (re-ranked):** IMP-003 (finish: marker plus the owner's answer on IMP-017); IMP-012 (stale test counts in
`docs/PROJECT_STATE.md`, docs only); IMP-001 if the owner approves the deletion; then IMP-013 or IMP-009 (missing tests). IMP-004
(automated dependency updates) needs a repository-settings decision by the owner.

### Cycle 2, 2026-11-16

Opened and green on CI at their exact heads. Each awaits the owner's merge decision. The merge gate in `AGENTS.md` section 13 also needs Quinn's review and the human decision.

- **PR #71**, Next.js 16.4.1 to 16.4.5, security bump for GHSA-mfr8-8qww-v76h. Merge this first.
- **PR #68**, IMP-003 price-line characterization tests. IMP-003 is now "PR open", not merged.
- **PR #69**, photo-credits external links pass the locale.
- **PR #70**, homepage and how-it-works no longer claim prices are "never estimated".

**School page accreditation records** (branch `cycle2/school-accreditation-records`, head `d9040c3`, pushed, **no PR**): the school page shows per-school accreditation records. It was built and reviewed three times by independent reviewers. The last review **failed** on two Medium wording contradictions, and the branch is parked on purpose. The product-integrity logic passed every review: no unchecked claim is ever shown as checked. **It must not be reported as passed, and it must not be merged yet.**

Remaining blockers:

1. Public text still says the platform does not verify accreditations. This is in `school-copy.ts:238-239` (EN) and `:356-357` (AR), which is the disclaimer at the bottom of the school and course pages. It is also in `site-copy.ts:119-120` and `:171-172`, which is the footer on every page.
2. The Terms in `legal-copy.ts:250` (EN) and `:575` (AR) say "We do not verify them". These are lawyer-owned.

Decision needed from the owner and the lawyer: may Bridge Knowledge say it checked an accreditation against the issuing body's register? Until the Terms are reconciled, do not merge. When decided, apply the shared wording to the four places above, and to the same sentence on how-it-works, search, home and advisor. Also update `docs/ARABIC_LAWYER_REVIEW.md` row 5, `docs/ARABIC_GLOSSARY.md` G-30, `docs/ARABIC_INVENTORY.md` rows and `docs/MVP_READINESS.md:62`.

**New backlog items from this cycle:** IMP-019 to IMP-025 (table above). Each is Low severity unless stated.

## Gap list vs Masiratna and LSI

Patterns only, written in our own words from public pages read on 2026-11-21 (robots.txt respected, a few pages per site;
desktop hero images of both sites did not load in the capture, so desktop was not checked). Nothing here is copied, and
nothing may be (`AGENTS.md` section 10). Status is as of 2026-11-21.

| #   | Pattern seen                                                                                        | Where we stand                                                                                          | Status                               |
| --- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| G1  | Home opens on a real photograph (both sites)                                                        | Photo hero built, London CC0, D-0070                                                                    | PR #76 open, review clean            |
| G2  | School page has photos, a short About, key facts and a link to the school's own site, in that order | Link moved to the header and About moved up; no school photos (0 of 49); About is a 1 to 2 line summary | PR #75 open, review clean; rest open |
| G3  | Prices and spec rows on programme cards (both sites show little or none, which is our advantage)    | Prices are already shown; "Not specified" appears for lessons a week and ages on compare                | open                                 |
| G4  | Numbered journey of about five steps, with "what happens next" after applying                       | 9-stage timeline is dense; visa and flight demo sections show before the application exists             | open                                 |
| G5  | Reassurance up front: independent, free to use, not a government body                               | Honest wording exists; not shown as a short block on the apply path                                     | open                                 |
| G6  | WhatsApp or another direct channel visible everywhere                                               | No support contact decided; owner decision                                                              | owner                                |
| G7  | Short first-step picker on the home page (residence, destination, study type)                       | Destination and course type picker exists; residence is not asked                                       | open                                 |
| G8  | Arabic is complete and consistent, Latin names kept inline                                          | Mixed English inside Arabic pages (course names, price-list notes, "Eaquals")                           | open                                 |
| G9  | Trust numbers with a source, a review widget and an accreditation page                              | Text-only trust cues; no invented numbers (correct); no review source exists yet                        | owner / later                        |
| G10 | Destination tiles all carry a photo                                                                 | 15 city photos cover 21 of 49 schools; 28 show the "Illustration" tile                                  | open                                 |

## Daily run 2026-11-21

First run of the daily team in a Claude Code session (the earlier scheduled attempts could not reach the repository).

**Audited.** Local build against a throwaway database, Playwright at 390 and 1280 px in English and Arabic, 12 page types.
No console errors, failed requests or horizontal overflow. Of 49 published schools: own photos 0, cover image 0, About summary
49 in both languages (about 237 characters), long description 0, website link 49, coordinates 0, contact email 0.

**New backlog items (all open).**

| ID      | Issue                                                                                                                         | Evidence                                                                                           | Effort |
| ------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------ |
| IMP-026 | Per-school photos: 0 of 49. Needs open-licence campus photos with licence and author, or written school permission            | `school_images` is empty; cover image null for all 49                                              | L      |
| IMP-027 | Long About story (80 to 150 words, English and Arabic) from each school's own page: 0 of 49                                   | `description` and `description_ar` empty for all 49; researchers must read only the school's pages | L      |
| IMP-028 | Arabic pages carry English course names and price notes                                                                       | Arabic school and course pages in the audit screenshots                                            | M      |
| IMP-029 | Compare page shows "Not specified" for lessons a week and ages, and an Illustration tile beside a real photo                  | `/compare` audit screenshot                                                                        | S      |
| IMP-030 | 28 of 49 schools show the Illustration tile; add open-licence city photos for the missing cities (for example Cork, Adelaide) | `src/lib/city-photos.ts` lists 15 cities                                                           | M      |
| IMP-031 | Apply page shows visa and flight demo sections before an application exists                                                   | apply-page audit screenshot                                                                        | S      |
| IMP-032 | Contact email and coordinates empty for all 49 schools (map and contact blocks cannot be built yet)                           | database counts                                                                                    | M      |

**Planned and built (three builders, three fresh checkers, no builder reviewed its own work).**

| PR  | Change                                                                                                                                        | Review result                                                                                | CI                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------ |
| #74 | Descriptive, locale-aware page titles (the builder found most pages already had good titles; the home page and the Arabic brand were the gap) | No High or Medium; 3 Low                                                                     | blocked, see below |
| #75 | School's own-website link in the school page header; About moved up                                                                           | No High or Medium; 3 Low (wording, one remaining second link)                                | blocked, see below |
| #76 | Photographic hero (London CC0), D-0070, scrim token, credits row                                                                              | No High or Medium; 5 Low (D-0070 sentence about contour lines is wrong, srcset, target size) | blocked, see below |

**Merged today:** nothing. **Deployed:** nothing.

**What failed and why.** Every CI job on every run since the #73 merge (runs 569 onward, including `main`) ends in 2 to 3
seconds with no log. Run 568 before it passed. A re-run failed the same way. This looks like a GitHub Actions runner or
account problem (for example billing), not code; the reason could not be read from here. Nothing is merged without green CI
on the exact head, so all three PRs wait.

**Open for tomorrow.** Fix Actions (owner). Then re-run CI on #74, #75 and #76 and merge those whose heads are green. Carry
the plainly correct Low findings into the next push that changes those files (D-0070 contour sentence and the hero srcset on
#76; reuse the old Arabic label on #75). Then IMP-030, IMP-029, IMP-031 (small), and start IMP-026 and IMP-027 in batches of
five schools, each from the school's own page, with the licence recorded.

**Re-ranked top 10.** 1 Actions fixed and the three PRs merged; 2 IMP-027 About stories (batch 1); 3 IMP-026 photos (batch 1);
4 IMP-030 city photos; 5 IMP-028 Arabic mixed language; 6 IMP-031 apply page demo sections; 7 IMP-029 compare gaps;
8 G4 journey and "what happens next"; 9 IMP-032 contact and coordinates; 10 IMP-021 accreditation wording (lawyer).

## Daily run 2026-11-25

**Context.** GitHub Actions has a $0 budget and the free November minutes are used up (the job never gets a runner). The owner
chose to wait until 1 December rather than spend. Rule for the team until then: no CI probes, no pushes that start CI (use
`[skip ci]`), work that needs no CI only. A full CI run is about 50 to 60 runner minutes, so the monthly allowance is about 50
runs; from 1 December at most three CI-starting pushes a day, each only after `pnpm verify:all` is green locally. The "Agent
worker tick" workflow (105 runs in total) is not the cause.

**Done (no CI used).** About-story research, batch 1, branch `daily/about-batch-1` (head `8434feb`, pushed with `[skip ci]`, no
PR): five schools, one per country (Languages International Auckland, Oxford School of English, Galway Cultural Institute, UVic
English Language Centre, BROWNS Brisbane), each written from the school's own pages only, with English and Arabic text (Arabic
awaiting a native read), sources and a check date recorded in `data/catalogue/about-stories/batch-1.json`. Nothing is loaded into
the database; the importer does not read this folder.

**Checks.** Two independent checkers, three fix rounds. Round 1 found 8 problems (claims taken from navigation menus, copied
runs of six or more words, Arabic errors, missing bidi isolates, prettier). Round 2 found 2 more (footer-only facts presented as
body facts, one Arabic mistranslation) and several small Arabic wording points. All are fixed; the last small pass (facts from
the page footer allowed and labelled in the notes, Arabic wording) was applied after the second check and has not had a third
review. The repository's Arabic style validator reports no problems for all five Arabic texts.

**Photos.** One candidate in total (Galway Cultural Institute, CC BY-SA 4.0, author TuIrlanda). Rejected: the building shows
"Galway Business School" lettering and nothing confirms it is the school's premises. The other four schools: no open-licence
photograph of the school found. Photos for schools therefore still need the owner's written permission requests or other
sources (backlog IMP-026).

**Lessons.** A summarising web fetcher is not page text; mechanical checks (six-word runs, supported-by-body) found problems a
read-through missed. Navigation menus and footers are not body text: rule written into the README.

**Open for tomorrow.** Batch 2 (five more schools) only after the importer shape is agreed; the join by slug, a validator for
`description_ar`, a gate on the Arabic native read, and the "Summary based on the school's website, checked on DATE" line are
needed in the importer and school page (one reviewed PR, after 1 December). On 1 December: one probe of PR 77's checks, then
re-run PRs 74, 75 and 76 once each and merge those that are green and reviewed.

## Daily run 2026-11-26

**Rule in force.** No GitHub Actions budget until 1 December: no CI probes, every push carries `[skip ci]`.

**Done (no CI used).** About-story research, batch 2, branch `daily/about-batch-2` (head `1e084ab`, pushed with `[skip ci]`, no
PR): five more schools, written with the batch 1 lessons built in (facts from page body or footer only, real page text fetched
with curl, mechanical six-word-run test, the repository's Arabic validator): Gateway School of English (Malta), CCEL
(Christchurch, New Zealand), Kensington Academy of English (London), Temple University TCALC (United States) and English Path
Toronto (Canada). File: `data/catalogue/about-stories/batch-2.json`. With batch 1, ten of the 49 live schools now have a drafted
About story (English and Arabic, Arabic awaiting a native read), none loaded into the database yet.

**Check.** One independent checker, no builder review: no High or Medium findings. Every statement in the five English texts is
supported by the school's own pages; no six-word runs; word counts 101 to 140 (English) and 81 to 119 (Arabic); the Arabic
validator reports no problems; JSON and prettier pass. Low points to carry into the loading change: «صفوف» could be «قاعات
دراسية» (Gateway, Kensington), «أسرة مضيفة» versus glossary G-23 «إقامة مع عائلة» (English Path), Temple uses «مركز» for a centre
inside a university and a native reader should confirm, "keeps classes small" is stated as fact where the other claims are
attributed (Kensington), and the Temple text describes the whole centre while the catalogue entry names its Intensive English
programme.

**Skipped and why.** Cork English College and Mount Maunganui Language Centre (the host answers a script with a browser-check
page; not bypassed), La Trobe College Australia (a university pathway college, not a language school), Rose of York (unusual
robots.txt), Impact English College (robots.txt reserves rights against AI use). Ireland and Australia are not covered in batch 2.

**Photos.** None found for any of the five (open-licence searches on Wikimedia Commons; the Kensington address search was
rate-limited and did not complete, which the note says).

**Open for tomorrow.** Batch 3 (more schools; Australia and Ireland need schools whose sites allow reading). Importer and school
page change to load the stories (after 1 December). Photo permission emails for the owner to approve (not sent).

## Daily run 2026-11-27

**Rule in force.** No GitHub Actions budget until 1 December: no CI probes, every push carries `[skip ci]`.

**Done (no CI used).**

- About-story research, batch 3, branch `daily/about-batch-3` (head `f4478ec`, no PR): ILSC Sydney, Cork English College, IBAT
  College Dublin, Rotorua English Language Academy and Adelaide University English Language Centre. Cork English College was
  readable this time (it had answered a script with a browser-check page on 25 November); Impact English College was skipped
  again (its robots.txt reserves rights against AI use) and Griffith English Language Institute was dropped (its pages show the
  programme moving to a new provider, so the catalogue entry looks stale: needs a catalogue check).
- Independent check of batch 3: 1 blocking finding (ILSC "launched 2010" is the campus launch year, not a founding year) and
  several Low points; all fixed. The five Arabic texts pass the repository's style validator.
- Housekeeping across batches 1 and 2 (heads `2ab5ed8` and `840c882`): Brisbane's Arabic text had dropped the "8" of "Level 8"
  (the planned loader's validator would reject it), now restored; classroom and homestay terms aligned with the glossary; one
  claim now attributed to the school ("says it keeps classes small"). With the three batches, 15 of the 49 live schools have a
  drafted About story (English and Arabic, Arabic awaiting a native read), none loaded yet.
- Planner agent's design for loading the stories: `docs/design/ABOUT_STORIES_LOAD_PLAN.md` (three small PRs, one additive
  migration for the story's checked-on date).

**Photos (new, needs an owner decision before any is loaded).** Open-licence photographs that clearly show the school's own
building were found for two schools and verified by an independent checker: Cork English College (two geograph photographs, CC BY-SA
2.0, N Chadwick and Kenneth Allen; which of the school's buildings is shown still needs a human check) and IBAT College Dublin
(File:IBAT College Dublin.jpg, CC BY-SA 4.0, Kjerish). Obstacles: `docs/MVP_READINESS.md` says "photos only with written
permission", and the `school_images` table can only record a written permission (it has no author, licence URL or source page
field; a CC photo would fit it only awkwardly). The owner's standing order allows open-licence school photos with licence, author
and source recorded, so a new DECISIONS record plus a small schema addition (author, licence URL, source page, basis) is needed
first. CC BY-SA also carries attribution and share-alike duties; the lawyer should confirm. Backlog IMP-026.

**Open for tomorrow.** Check batch 4 candidates (more Canada, United Kingdom, United States, New Zealand, Australia, Malta);
Griffith catalogue entry; photo-policy decision record (draft only, owner decides); on 1 December the CI probe and the PR order
(PR 77, 74, 75, 76, then the three loader PRs).

## Daily run 2026-11-28

**Rule in force.** No GitHub Actions budget until 1 December: no CI probes, every push carries `[skip ci]`.

**Done (no CI used).**

- About-story research, batch 4, branch `daily/about-batch-4` (head `5ff6632`, no PR): London School of English, International
  House Malta, Auckland English Academy, CU Boulder International English Center and the University of Calgary English
  Language Program. Claims the schools make about affiliations, licences, ratings, rankings and guarantees were left out on
  purpose. The text of each story follows what the page says, with school claims attributed.
- Independent check of batch 4: 1 blocking finding (a Calgary Arabic course-level phrase) and several Low points; all fixed. The
  five Arabic texts pass the repository's style validator. With batches 1 to 4, 20 of the 49 live schools have a drafted About
  story (English and Arabic, Arabic awaiting a native read), none loaded yet; 29 remain.
- Catalogue discrepancy found: Calgary's catalogue entry says "13-week certificate", the school's pages say 12 weeks (winter) or 13
  (spring, fall). Fix in the catalogue, not in the story.

**Griffith English Language Institute (checked, owner decision needed).** Its own pages (Navitas English) say that from October
2026 (the FAQ: 12 October 2026) the programmes are delivered by Navitas English Services Pty Ltd (CRICOS provider 00289M) on
behalf of Griffith University, with new Confirmations of Enrolment, new conditions and the course names General English and
Academic English. Our entry is partly stale, not wrong: it already says "(Navitas English)" and its 2027 fees were checked on
2026-11-08, after the switch. Gaps: the legal entity and CRICOS number are not recorded, the stored course code (0101937) may
predate the switch, course names may need updating, and the accreditation claim is a Navitas-level claim. The catalogue should
be updated (keep listing it). Question for the owner: does the category "university pathway language centre" still fit a
Navitas-run programme, and which of the two domains is the canonical website?

**Photos.** None found for the five batch 4 schools (open-licence Commons searches; one IH Malta query did not complete and the
note says so).

**Open for tomorrow.** Batch 5; on 1 December the CI probe (re-run PR 77's checks first), then the PR order (77, 74, 75, 76,
then the three loader PRs); the Griffith catalogue update is a data change for a reviewed PR after 1 December.

## Daily run 2026-11-29

**Rule in force.** No GitHub Actions budget until 1 December: no CI probes, every push carries `[skip ci]`.

**Done (no CI used).**

- About-story research, batch 5, branch `daily/about-batch-5` (head `0ea83f5`, no PR): NZLC Auckland, UT Austin English Language
  Center, Dalhousie English in Canada, DCU International Academy (Dublin) and Lewis School of English (Southampton).
- Independent check: no High or Medium findings; four Low points fixed (one Dalhousie phrase that stated a list as fact, DCU's
  student-support lines now attributed to the university's information page, two Arabic words). The five Arabic texts pass the
  repository's style validator. With batches 1 to 5, 25 of the 49 live schools have a drafted About story (English and Arabic,
  Arabic awaiting a native read), none loaded yet; 24 remain.
- Catalogue data points for a reviewed data PR after 1 December: NZLC (pages say 1984) and Lewis (pages say 1976) have no founding
  year in the catalogue; DCU's catalogue summary mentions General English, IELTS and a 25-week work-and-study programme that its
  page bodies do not describe (menu only).

**Photos.** None found for the five batch 5 schools (about 14 Commons searches).

**Native-read list (Arabic wording the drafters chose).** «مركز متعدد الأديان» (DCU Inter-Faith Centre), «أكر» (acres), «برنامج
للبالغين» (Lewis adult programme), «مركز» for a centre inside a university (CU Boulder, Adelaide, Temple), «كلية» (IBAT),
«صندوق خيري» (London School of English), «عالٍ» in the Calgary level names, «للناشئين» (Cork juniors).

**Open for tomorrow.** Batch 6. On 1 December: one probe of PR 77's checks, then PR order (77, 74, 75, 76, then the three loader
PRs), at most three CI-starting pushes a day after a green local `pnpm verify:all`.

## Daily run 2026-11-30

**Rule in force.** No GitHub Actions budget until 1 December: no CI probes, every push carries `[skip ci]`.

**Done (no CI used).**

- About-story research, batch 6, branch `daily/about-batch-6` (head `5c56717`, no PR): Rose of York (London), International House
  London, University of Auckland English Language Academy and the University of Ottawa English Intensive Program. Only four
  schools, because the rest of the live list are other campuses of schools already covered or pre-sessional pathway entries.
- Independent check: no High findings, no factual errors. One Medium (Ottawa: school claims about levels, terms and the credit
  course were not attributed) and several Low wording points, all fixed. The four Arabic texts passed the repository's style
  validator in the researcher's and the checker's runs; after the fixes I re-checked by script that isolates are balanced and
  numbers match in English and Arabic. With batches 1 to 6, 29 of the 49 live schools have a drafted About story, none loaded yet;
  20 remain, and by the strict rules most of those are pathway entries or extra campuses (owner call needed on whether they get a
  story).
- Rose of York gives conflicting founding dates on its own pages ("since 1989", "early 1980s", "over 30 years"); the draft says only
  "over 30 years", attributed to the school.

**Photos.** International House London: one banner photo (CC BY-SA 3.0, uploaded by an account named after the school; human check).
Rose of York: one candidate that shows the school's former Hallam Street site, not the current Oxford Street address, so it must not
be shown as the current building. None found for Auckland and Ottawa (Commons searches were rate-limited).

**Native-read list (additions).** «أكاديمية» (Auckland, a deliberate departure from the glossary word «معهد»), «برنامج» and
«برامج» for programmes (Auckland, Ottawa; glossary G-20), «الاتصال المؤسسي» (organizational communication), «الأشخاص المحرومين»
(International House Trust), «يومًا تعريفيًا» (Integration Day), «الناشئين» (young learners).

**Open for tomorrow.** On 1 December: one probe of PR 77's checks, then PR order (77, 74, 75, 76, then the three loader PRs), at most
three CI-starting pushes a day after a green local `pnpm verify:all`.

## Not audited / limits

- **Not run:** `pnpm build`, `pnpm test:integration`, `pnpm test:e2e`, `pnpm db:generate`
  (all need a database, a browser or are excluded by the task). Only unit tests, lint and
  typecheck were run. `pnpm format:check` was not run.
- **No coverage run**, so "untested" means "no test names the function", not "no branch is
  exercised". IMP-009 and IMP-013 are indirectly exercised by integration tests.
- **Dependency changes were not checked** for security content (only `pnpm audit`, which was
  clean). No upgrade was attempted or tried in a branch.
- **Not audited in depth:** authorisation of each of the 95 route handlers (spot-checked
  mutating routes for body size cap, validation through services and rate limits; routes
  without a body were not individually traced), the 21 schema files and 27 migrations, query plans (no database), the Arabic copy and its style checks, accessibility at
  runtime (only code-level searches; the e2e axe suite was not run), visual design, bundle
  sizes, and `scripts/` and `.github/workflows/agent-worker.yml`.
- **Possible N+1 queries** were searched for only as awaited writes inside loops in
  `src/server/services/`; a read N+1 in page components or `school-search.service.ts`
  was not traced end to end.
- **Not read:** `.env*` files and any secret; `handoff/` and `docs/AI_HANDOFF.md` beyond
  a search for test counts; the open pull requests and other branches.
- **Least certain items:** IMP-006 (whether the biased IDs matter depends on whether a
  reference is ever a credential, which was not checked), IMP-008 (impact depends on the
  catalogue growing; no query plan seen), IMP-011 (batch sizes unchecked).

## Gap list refresh 2026-12-06 (Masiratna and LSI)

**Method.** Read on 2026-12-06 in a normal browser, read-only: Masiratna 5 pages (home, about Australia, visa service, reviews, partners) and LSI 5 pages (home, London Central centre page, quote entry, accommodation, Intensive English course). No forms filled or submitted, no logins, no chat widgets opened; the LSI cookie banner offered only "Accept", so it was left untouched. `robots.txt` was not fetched for either site (nothing was crawled; only pages linked from each site's public menus were opened). Screenshots were looked at, not saved. Patterns only, in our own words, no competitor numbers (`AGENTS.md` section 10). Masiratna turned out to be an Australia-only agency for Saudi students: no city, school or price pages exist, so those could not be compared. Our own pages were read from the code only; the live site was not reachable. "In progress, this PR" means other workers are adding it today.

| #   | Pattern seen                                                                                                                                                                               | Where we stand                                                                                                                         | Status                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| G1  | Home opens on a real photograph (LSI: students in class; Masiratna: a cinematic Gulf-meets-Australia image with a slow reveal)                                                             | Photo hero merged (PR #76, D-0070)                                                                                                     | done                                                                                    |
| G2  | Centre page: photos, intro, facts, then link out                                                                                                                                           | Own-site link in header and About moved up (PR #75 merged); anchored sections exist; photos still 0 of 49 schools (IMP-026)            | partly done; photos open, owner (permission or licence decision)                        |
| G3  | Course page shows a fixed spec block: lessons a week, lesson length, hours a week, allowed weeks, ages, which centres offer it (LSI). Masiratna shows no course data at all                | We show prices (our advantage); "Not specified" can still appear for lessons a week and ages; not re-checked live                      | open (data-bound, see D1)                                                               |
| G4  | A visible student journey: what happens before arrival, on arrival, orientation, progress checks, graduation (LSI home); Masiratna frames "from first call to settling in"                 | Six-step public path and "What happens next" on the application exist; apply page showed visa and flight demo sections early (IMP-031) | partly done; open                                                                       |
| G5  | Reassurance near the action: who they are, what is free, official registration (Masiratna links to a state agent register; LSI shows accreditation links in the footer)                    | Honest wording exists, not a short block on the apply path; no entity to point a register at                                           | wording: open, developer; register link: owner (legal entity)                           |
| G6  | A direct channel in every header and footer: WhatsApp, phone, email, office list (Masiratna); phone and email per centre (LSI)                                                             | No support contact decided; `/support` exists                                                                                          | owner (WhatsApp, phone, offices)                                                        |
| G7  | First step asks where you live, then language, destination, programme (LSI home and quote)                                                                                                 | Destination and course type picker exists; residence not asked                                                                         | open                                                                                    |
| G8  | Arabic is the main language, with an English switch in the header (Masiratna); LSI has no Arabic                                                                                           | Full Arabic exists; English course names and price notes still appear inside Arabic pages (IMP-028)                                    | open                                                                                    |
| G9  | Social proof with a source: a Google rating and count at the top of each centre (LSI); a reviews page (Masiratna, whose embedded review widget showed a "trial expired" message when read) | Text-only trust cues; no invented numbers; no review source                                                                            | owner (reviews source); note: do not embed a third-party widget unreviewed              |
| G10 | Every destination tile carries a photograph                                                                                                                                                | 15 city photos today; 22 more cities and 7 country banners being added                                                                 | in progress, this PR                                                                    |
| G11 | Motion: slow hero reveal, counters and fade-in sections (Masiratna); LSI is mostly static                                                                                                  | Restrained scroll reveals and hover lift being added                                                                                   | in progress, this PR. No animated "years or students" counters: we have no real numbers |
| G12 | A quote form beside every centre page, plus "Get a quote" in the header at all times (LSI)                                                                                                 | Running quote on the course page; a persistent entry from the school page and header was not confirmed                                 | open (check, then add)                                                                  |
| G13 | One accommodation page that explains each type (homestay, residence, apartment), who each suits and what is included, then per-centre detail (LSI)                                         | Accommodation lists per school; no page explaining the types                                                                           | open                                                                                    |
| G14 | Per-destination and per-centre FAQ (LSI home and centre pages)                                                                                                                             | FAQ only on how-it-works                                                                                                               | open                                                                                    |
| G15 | Destination guidance written for one audience: Gulf students (Masiratna: life, weather, who looks after Saudi students abroad)                                                             | City photos and school facts only; no short "living there" note per country                                                            | open; facts must be sourced, no copying                                                 |
| G16 | Per-centre practical facts: address, phone, map, staff names, nationality mix (LSI)                                                                                                        | Contact email and coordinates empty for all 49 schools (IMP-032); nationality mix is not collected                                     | owner / schools (data from schools); map once coordinates exist                         |
| G17 | In-page tabs on a centre page (Intro, Why, Courses, Schedule, Accommodation, Reviews) that stay in view while scrolling (LSI)                                                              | Anchored sections exist; whether they stay in view was not checked                                                                     | open (check)                                                                            |
| G18 | A visa service intake with document upload and an explicit data-protection consent line for Saudi law (Masiratna)                                                                          | `/visa` page exists; no upload; consent wording is a lawyer matter                                                                     | owner / lawyer (consent wording, uploads); not a quick developer item                   |
| G19 | University or school partner logos filterable by region (Masiratna partners page)                                                                                                          | Schools listed with real data; no partner-logo wall, and none may be shown without permission                                          | owner (partnerships, logo permission)                                                   |
| G20 | Several offices named by city (Masiratna: Riyadh, Jeddah, Melbourne)                                                                                                                       | No office                                                                                                                              | owner (not applicable until an entity exists)                                           |

**Needs the owner:** G2 photos, G5 register link, G6, G9, G16 data, G18, G19, G20 (payments are not in play; none of the patterns above needed them).
**A developer can do now without owner answers:** G3 (layout), G4, G5 (wording), G7, G8, G12, G13, G14, G15, G17.

### Do now without owner answers (ranked)

| Rank | Item                                                                                                                                        | Gap      | Effort |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------ |
| 1    | Hide the visa and flight demo sections until an application exists (IMP-031)                                                                | G4       | S      |
| 2    | Put "Get a quote" or "Start an application" in the header and as a persistent block on school and course pages; confirm sticky section tabs | G12, G17 | S      |
| 3    | Short reassurance block on apply and home: independent, free to use, not a government body (existing honest wording only)                   | G5       | S      |
| 4    | Spec block on the course page (lessons a week, lesson length, weeks, ages) that hides rows with no data instead of "Not specified"          | G3       | S      |
| 5    | Arabic pages: Arabic course names and price notes, Latin names kept inline (IMP-028)                                                        | G8       | M      |
| 6    | Accommodation explainer page for homestay, residence and apartment, using only types already in the catalogue                               | G13      | M      |
| 7    | Ask "where do you live" as the first step of the home finder and carry it into search                                                       | G7       | M      |
| 8    | FAQ per country on the destination page, answers drawn from our own catalogue and visa pages, in English and Arabic                         | G14, G15 | M      |

**Could not read or check:** Masiratna has no country, city, school or price pages (Australia only), so those comparisons are blank. The LSI quote wizard was not entered (the first step asks for residence; no booking was started). LSI desktop motion was not judged beyond static screenshots. Our live site was unreachable, so our column comes from the code and the log.

## Cycle 2026-12-14: catch-up after the verification of the process

Why this entry exists: a verification on 2026-12-14 found this log had no entry after 6 Dec although about 20 PRs
merged. This one fills the gap from the merge record; it is written from `git log` and the PR list, not from the cycle
sessions' own transcripts (which were not read).

**Merged since the last entry (all merged, CI green on the five required jobs where checked):** 78 open the site
before the legal rows (D-0071); 79 error reporting, uptime docs, restore runbook; 80 transactional email (needs env
vars to go live); 81 agent watch (D-0074); 82 separate admin address (D-0075); 84 five UX fixes and a flaky
admin-2fa test fix (folded into 86); 87 scroll reveals (D-0076); 88 hide demo steps on drafts, Arabic course names;
89 About stories data (loader still inert, nothing loaded); 90 safer page-check scripts; 91 motion M1; 92 agent
access guard tests; 93 review follow-ups; 94 pure-helper tests; 95 PR template for the merge gate; 96 parallel
notice sends; 97 colour and shadow polish; 98 redesign plan; 99 Ink and oxblood palette, no gradients (D-0077);
100 photos for 23 more cities and 7 countries; 101 scroll-linked background (D-0078); 102 calm UI pass; 103 human UI
pass (D-0079).

**Process gaps found (verification of 2026-12-14):** PR 77 merged with no normal CI on its head; PR 75 merged after a
failing job; no recorded fresh-session review for PRs 94 to 103; no Monitor agent; the 5-hourly prompt named a branch
that does not exist and an old model rule; the daily run depended on a stored prompt that could not be read; this log,
`docs/TASKS.md` and `docs/MVP_READINESS.md` were stale.

**Done this cycle:** D-0081 (models, the gate binds the cycle, Monitor, no fixed branch); `.claude/agents/monitor.md`
and `docs/agents/MONITOR.md`; `docs/agents/DAILY_RUN_PROMPT.md`; the review of PRs 94 to 103 recorded in
`docs/reviews/2026-12-14-prs-94-103.md` (0 High, 4 Medium, all fixed); both scheduled prompts rewritten to follow
D-0081; TASKS and MVP_READINESS dated.

**Lesson.** A merge record shows that work happened, not that the gate was met. Reviews have to be written down at the
time, in the repo, or the audit cannot tell a skipped review from a missing note.

**Workflow improvement (applies from the next cycle).** Before merging, the cycle writes its review record to
`docs/reviews/` and runs the Monitor; a PR with no review file and no green exact-head CI is not merged.

**Backlog (ranked, owner: the next cycle unless noted).**

1. Finish browser journeys on a local build for the admin portal and key flows with seeded test accounts (the cloud
   session cannot type real passwords on production).
2. Agent-link edge cases in `tests/unit/linked-students.test.ts` (agent revoked and pending; null user id).
3. `field.ts` invalid ring as a token; `@source not` for docs in Tailwind; `https://` for two CC0 licence URLs.
4. PR template: add "could an Android app call this" and "reviewed by a fresh session".
5. Check `/countries`, `/cities`, `/en`, `/ar` return 404 by design, and the hero/footer photo label.
6. Owner-only, parked: legal entity, terms and privacy review, native Arabic read, school photo permissions, domain,
   paid hosting, email provider, backup restore test, Sentry key check, About-story load.

## Cycle 2026-12-14 (10:23 UTC run): compare page wording

**Item:** programme plan item 1 (`docs/design/PROGRAMME_PLAN.md`): the compare page said "Not specified" for facts a
school has not published. Now "Not published by the school" / "لم ينشره المعهد" (existing Arabic string), and with two
or more schools compared a row no school publishes (lessons, length, ages, course types) is hidden. PR 109.

**Method (D-0081):** Sonnet led; a Haiku worker wrote the failing tests, then the change (7 tests failed first); a fresh
Sonnet reviewer (`rtl-a11y-reviewer`) read the remote diff and ran the app at 390 and 1280 px in English and Arabic;
a second Haiku worker closed the three Medium findings (test gaps). Review: `docs/reviews/2026-12-14-pr-109-compare.md`.

**Checks that ran:** unit 3,867 passed; `pnpm verify:all` exit 0 on `5e61a8a` (3,861 unit, 1,247 integration);
`pnpm db:generate` no drift. `pnpm test:e2e` not run (nothing under `src/app/`).

**Not merged:** Quinn's review (`AGENTS.md` section 13, step 3) cannot be done by a Claude session; the PR is left
ready.

**Lesson.** The first review found only test gaps, not defects: tests written first by the worker covered the
"everyone unpublished" case but not the mixed, three-school and Arabic cases the rule also governs. Ask the worker for
the cases the rule _distinguishes_ (all, some, none; one school, many; each locale), not only the headline case.

**Workflow improvement (from the next cycle).** Put "list the cases that distinguish the rule (all/some/none, one/many,
en/ar)" in every Haiku test brief, so the reviewer's Medium findings are not spent on test gaps.

**Caught by CI, not locally:** `pnpm test:e2e` was skipped because nothing under `src/app/` changed, but
`tests/e2e/compare.spec.ts` counted exactly 8 rows and the changed component renders on that page; CI End-to-end failed
on `278eef8`. Fixed in `8eedc30` (expected rows derived from the picked schools' data; 13/13 compare e2e pass locally).
Lesson: the "run e2e when `src/app/` changed" rule is too narrow. Run the e2e spec for any page a changed component
renders on (`grep -l` the component's page in `tests/e2e/`), at least with `pnpm exec playwright test <file>`.

**Flaky test found (not this PR's):** `tests/integration/ai-agents-executions.test.ts` ("keeps secrets, tokens and card numbers
out of every table") fails by chance when a random UUID in the stored rows contains the bare string `"4111"` (seen once in CI
on `5e61a8a`; the same suite passed 68/68 locally). Fix for its own PR: assert the spaced form `4111 1111`, not bare `4111`.

**Backlog after this cycle (ranked).** 1 the flaky-test fix above; 2 real-browser audit and `docs/design/LIVE_SITE_AUDIT.md`; 3 signed-in checks on
a local seeded database; then the items in the previous entry.

## Cycle 2026-12-16 (05:23 UTC run): local browser audit

- **Done:** first real-browser audit of the public pages, on a local seeded build (80 runs: 5 pages, 4 widths, en/ar, light/dark, plus no-JS `/schools`). Result in `docs/design/LIVE_SITE_AUDIT.md`: no overflow, broken images, clipped text or console errors.
- **Method:** Haiku worker ran the audit; Sonnet read the report and the doc. Docs only, no code changed.
- **Lesson:** the sandbox Chromium can run a full viewport and language matrix when no connected Chrome is available, so audits need not wait for the person's browser.
- **Improvement:** the audit found Arabic school cards show English school names (no Arabic name field in the catalogue). Backlog: decide Arabic names or a deliberate "English name" label; add a theme toggle if wanted.

## Cycle 2026-12-16 (10:23 UTC run): signed-in student audit

- **Done:** local signed-in audit of the student journey (register, save, compare, dashboard, three applications, withdraw, visa, support, complaints, signed-out visits). Result in `docs/design/SIGNED_IN_AUDIT.md`. No overflow, console errors or failed requests.
- **Method:** Haiku worker ran the audit; Sonnet checked that `/account` has no page and that nothing links to it. Docs only.
- **Findings for the backlog:** (1) a withdrawn application still shows "In progress" on its stage and leaves flight, arrival and message actions enabled (server rejection not tested); (2) visa, flight and arrival actions show before an offer is accepted (product call); (3) `/account` is a 404 but nothing links to it; (4) no `loading.tsx` anywhere; (5) signed-out `/visa` and `/support` render without redirect (confirm intended).
- **Lesson:** a worker's UI-state finding is a claim until the server rule is read; items 1 and 2 need a service-level check before any fix.
- **Improvement:** next, read the application service rules for withdrawn status, then fix the stage text and disable actions in a tested PR.

## Cycle 2026-12-16 (15:23 and 20:23 UTC runs): ended applications, `/account`

- **Done (15:23, PR 114):** an application that is withdrawn, cancelled or rejected no longer takes journey records on the server, and its page shows a note instead of buttons. Integration test written first.
- **Done (20:23):** `/account` now redirects to `/account/privacy` instead of a 404. e2e test written first (failed with 404, then passed).
- **Correction:** the signed-in audit listed "no `loading.tsx`" as a finding. That is deliberate (ARCHITECTURE.md, DESIGN_SYSTEM.md). The audit doc and the earlier log line are corrected; no loading screen was added.
- **Lesson:** a worker's "missing" finding must be checked against `docs/` before it becomes a backlog item. Two of the audit's five items (loading states, the `/account` 404) were either deliberate or harmless.
- **Improvement:** next, the product call on visa/flight/arrival before an offer is accepted needs the owner's word; until then, pick data or photo work.

## Cycle 2026-12-17 (05:23 run and the co-owner's decision): steps wait for an accepted offer

- **Done:** visa, accommodation, flight, pre-departure, arrival and study open only once the offer is accepted (D-0083). Server refuses earlier with a conflict; the page shows an English and Arabic note. Unit and integration tests written first (red, then green); two e2e tests updated.
- **Also:** no photo PR (only Hamilton, NZ lacks one, and Wikimedia search was overloaded). Docker Hub 429s failed CI on PR 115 until a real commit started a new run; the lasting fix is a Docker Hub login in the workflow.
- **Lesson:** when a rule changes what a page shows, the e2e tests that drive that state (here a flight demo on a submitted application) need a way to reach the new state, or lose coverage. This change moved the demo's wording check to unit tests; a test helper that sets an application's status would restore the end-to-end check.
- **Improvement:** add an e2e helper that moves an application to `offer_accepted`, then re-add the flight-demo e2e.

## Cycle 2026-12-17 (15:23 UTC run): CI database image mirror

- **Done (PR 117):** CI's two Postgres service containers now pull from Amazon's public mirror, not Docker Hub. All five jobs passed on the exact head, merged. Production check: `/account` answers 307 and `/api/v1/health` is ok (49 published), so PR 115 is live.
- **Lesson:** a CI rate-limit fix can only be tested by CI itself; open it as a small PR on its own so a failure reverts cleanly.
- **Improvement:** the e2e suite has no database access, so the offer-accepted helper needs a seeded fixture or a test-only API, not a direct status update. Backlog: pick one and restore the flight-demo e2e.

## Cycle 2026-12-17 (20:23 UTC run): end-to-end path to an accepted offer

- **Done:** the school-dashboard e2e now carries on past "Start review": the school issues an offer, the student signs back in, the flight step is still closed, then "Accept offer" opens it. This restores the browser check of the simulated flight search that D-0083 had moved to unit tests. Passed locally (21s).
- **Lesson:** the "needs a DB helper" idea was wrong; an existing e2e already drove the school and administrator accounts, so extending it cost 12 lines and no new fixture.
- **Improvement:** before adding test infrastructure, grep the e2e folder for a spec that already reaches the state.
