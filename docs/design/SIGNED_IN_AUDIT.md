# Signed-in student audit

Date: 2026-12-16
Branch: `claude/signed-in-audit-1216` (base commit `b89edba`)
Build: `pnpm build` (Next.js 16.4.5, production), served with `SITE_ACCESS_GATE=off pnpm start` on `http://localhost:3000`.
Database: local PostgreSQL 16, migrated and seeded (20 schools, 60 courses).
Tooling: Playwright (chromium at `/opt/pw-browsers/chromium`), tracing off. Scripts lived in `/tmp/audit2`, outside the repo.

## Method

1. Registered a fresh student through `/register` with an `@example.test` address.
2. Saved two schools (Bayfront School of English, Castlerock English School) and opened `/compare` from `/dashboard`.
3. Started application A (Bayfront) and application B (Castlerock) from the school course pages. Submitted both.
4. Walked application C (Charles River English Academy) from draft: submitted it, picked and confirmed a demo flight, recorded a visa appointment date.
5. Withdrew application B through its confirmation dialog.
6. Measured every signed-in page at widths 320, 390 and 1280, in `en` and `ar` (cookie `bk_locale`). Recorded HTTP status, final path, console errors, page errors, failed or 4xx requests, and document horizontal overflow.
7. Visited each signed-in page, and the two applications, signed out.

The only page-level signal that needed a manual read was the text and button state of each application. Screenshots were saved to `/tmp/audit2` at 1280 and were not reviewed visually.

## Findings

Each finding lists the page, the width and language where it was seen, and a suggested fix.

1. `/account` (320, 390, 1280; en and ar; signed in and out): returns 404 "We couldn't find that page". Only `/account/privacy` exists. No link to `/account` was found in `src/`. Fix: redirect `/account` to `/account/privacy`, or add an account overview.
2. `/applications/[id]` for a withdrawn application (1280, en): the journey still says Application "In progress" with "Your application is prepared and sent to the school", while the card says "This application was withdrawn. Nothing more will happen on it." Fix: show the withdrawn state on the Application stage and remove the in-progress copy.
3. `/applications/[id]` for a withdrawn application (1280, en): the flight options, "Confirm I've arrived" and "Send message" are all enabled. Only "Confirm this flight (demo)" and "Record appointment" are disabled. Fix: disable or hide the action controls once the status is `withdrawn`. Server behaviour was not tested.
4. `/applications/[id]` before an offer (status "In review", 1280, en): "Record appointment" is enabled, the flight demo renders, and "Confirm I've arrived" is enabled while the Offer, Accepted and Arrival stages read "Not yet". Fix: gate visa, flight and arrival actions on `offer_accepted` or later, or show them read-only until then. This is a product decision: the code comment at `JourneyTimeline.tsx` L482-499 says the stages open once the application is with the school.
5. `/applications/[id]` draft (1280, en): visa, flight and later steps show "This step opens once you submit your application. Until then there is nothing to do here." Observed as intended. No demo step appears before submit.
6. `/applications/[id]` flight demo (1280, en): after confirming a flight it shows "Simulated, no real booking made." Observed as intended.
7. `/applications/[id]` withdraw (1280, en): the first click opens the "No, keep it" / "Yes, go ahead" dialog. Confirming moves the status to Withdrawn on the page and on `/dashboard`. Observed as intended.
8. `/applications/00000000-0000-0000-0000-000000000000` (320, 390, 1280; en and ar): returns 404 with "We couldn't find that page" (en) and "ما لقينا هالصفحة" (ar). The browser logs one resource 404 in the console, which is expected.
9. Signed out, `/dashboard`, `/compare`, `/complaints`, `/account/privacy`, `/applications/[id]` redirect to `/login` (200 after redirect, page title "Sign in"). The query string was not recorded, so the `?next=` value was not checked. Fix: none needed. Add a `?next=` assertion if the redirect target matters.
10. `/visa` and `/support` (signed out, 390, en): render without redirect, showing "Visa guidance" and "Ask a question". This may be intended, since these pages are public. Confirm, because the brief lists them as signed-in pages.
11. Loading states: no `loading.tsx` exists anywhere under `src/app/`. This is deliberate (see `docs/ARCHITECTURE.md` and `docs/DESIGN_SYSTEM.md`: a `loading.tsx` breaks the page with JavaScript off and turns `notFound()` into a 200), so it is not a defect. Not measured under throttling. A no-JavaScript-safe approach is still open in `docs/TASKS.md`.
12. Horizontal overflow: `document.documentElement.scrollWidth` equals the client width on all 10 pages at 320, 390 and 1280, in en and ar. Decorative SVG paths extend past the viewport edge (right edge at 368 px at 320 and 438 px at 390) inside a clipped container, which did not cause page scroll. No fix needed.
13. Console and network: no page errors and no failed requests on any signed-in page, except the expected 404s on `/account` and the nonexistent application id.
14. `/compare` (320, 390, 1280; en and ar): renders the two saved schools in a comparison table with per-school currency. No errors. Observed as intended.
15. Arabic: every page renders Arabic headings in `ar` (for example "لوحتي" on the dashboard). The Arabic text itself was not reviewed for quality or RTL alignment beyond the overflow measurement.

## Not run or not reachable

- Visual review of screenshots at each width: not done. Overflow was measured by script, not by eye.
- Loading and slow-network states: no throttling was applied, so skeleton or spinner behaviour was not observed.
- Server enforcement of the enabled actions on withdrawn and pre-offer applications (findings 3 and 4): the buttons were not clicked, so the server response was not checked.
- Keyboard and screen-reader behaviour: not audited.
- Family and counsellor link flows (on `/dashboard`): not walked.
- School and admin roles, and admin pages: out of scope, not touched.
- Account settings beyond `/account/privacy`: no such page exists (finding 1).

## Test data left behind

The local database now holds one audit student (`audit-*@example.test`) with three applications: A submitted, B withdrawn, and C submitted with a demo flight and a visa date recorded. The student also has two schools saved. No other data was changed.
