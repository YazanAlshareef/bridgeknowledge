# MVP readiness (no spin)

One page. Two different questions, answered separately. Status is as of **10 Nov 2026**, on `main` (`b81cf9b`).

Labels: VERIFIED = read in this repository; REPORTED = someone told us (the builder has no access to Vercel or Neon);
UNVERIFIED = nobody has checked. Status words: **done**, **not done**, **owner-only** (only the owner or a professional
can do it; the code cannot).

## A. Ready to SHOW partner schools privately?

**Closer, but not confirmed.** The data part is done: the real catalogue is loaded. What is left is on the owner's side
and has not been re-checked since 26 Oct: that the access gate is on, and that an administrator can sign in. What
"privately" means: the access gate on, a real catalogue, an administrator who can sign in.

| Item                                                                            | Status               | One line                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Access gate (HTTP Basic code; the site is closed to everyone else)              | done in code         | VERIFIED: on by default in Production, fails closed. **Not checked since 26 Oct:** whether the owner has set `SITE_ACCESS_CODE` in Production.                                                                                                                           |
| Search engines kept out                                                         | done, on purpose     | VERIFIED: `SITE_INDEXING` unset means `noindex` and a disallow-all robots file. Indexing stays off by decision until every row in B is done.                                                                                                                             |
| #42 merged and deployed                                                         | done                 | VERIFIED: the merge of #42 is on `main`. REPORTED: Production built from `main` `b81cf9b` on 2026-11-10 (that build ran the catalogue load).                                                                                                                             |
| Migrations 0017 to 0026 on the live database                                    | done                 | REPORTED (build log of 2026-11-10). The catalogue load refuses to run unless 0024, 0025 and 0026 are all recorded (VERIFIED in code), and it ran. The Production build applies migrations on each deploy (D-0025). No GitHub secret or variable is needed for any of it. |
| Migration rehearsal workflow                                                    | gone                 | The GitHub Actions rehearsal and the GitHub load workflow were removed (D-0067). Nothing in GitHub needs a database secret or variable.                                                                                                                                  |
| Administrator login                                                             | done in code         | VERIFIED by CI and tests; **not checked** on the real database: whether a first administrator exists, and nobody is known to have used a real authenticator app (`docs/CONTROL_ROOM_WALKTHROUGH.md`).                                                                    |
| Preview with its own database (to try everything without touching the live one) | not checked          | Guide: `docs/PREVIEW_DATABASE.md` (it was on `claude/migration-rehearsal`; not re-checked since 26 Oct). The owner clicks it in Neon and Vercel.                                                                                                                         |
| Real catalogue loaded                                                           | done                 | REPORTED: 42 schools published (Australia 9, United Kingdom 9, New Zealand 8, Canada 5, Ireland 5, Malta 3, United States 3; counts VERIFIED from the file); `/api/v1/health` shows `publishedSchools` 42.                                                               |
| The 20 demo schools handled                                                     | done                 | REPORTED: archived (20), none still published. Archived, **not deleted**: they are still in the database. Deleting them is a separate owner decision.                                                                                                                    |
| Arabic pages usable                                                             | done in code         | VERIFIED: the site is built English and Arabic, right-to-left, with tests. **Not done:** a native Arabic read of the interface and of the new catalogue wording (see below).                                                                                             |
| Each school's facts confirmed by that school                                    | not done, owner-only | The catalogue says what is verified and how. A partner will check their own page first; expect corrections.                                                                                                                                                              |
| Schools still waiting for a price list                                          | not done, owner-only | `docs/catalogue/NEXT_BATCH.md` lists them. The emails need the owner's approval before anything is sent (`data/catalogue/REQUEST_PRICE_LISTS.md`).                                                                                                                       |
| Prices read again from 1 January 2027                                           | not done             | Rows stored at a 2026 fee year must be re-read on or after 1 Jan 2027 (`docs/catalogue/NEXT_BATCH.md`, section D).                                                                                                                                                       |
| Neon backup branch `before-catalogue-1106`                                      | not done, owner-only | REPORTED: it still exists. It is the way back, and it holds a full copy of live data. The owner deletes it after checking the live site.                                                                                                                                 |

**Missing for a private partner demo, in order:** the owner checks the live site; the owner confirms the access gate is on
and an administrator can sign in; someone who reads Arabic checks the pages; the owner sends the (approved) price-list
emails to the schools that are waiting.

## B. Ready for PUBLIC launch?

**No.** Every row below must be "done" before real families or real student text.

| Item                                                              | Status               | One line                                                                                                                                                          |
| ----------------------------------------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Legal entity (a company that can sign contracts and hold data)    | not done, owner-only | Nothing in the code can stand in for it.                                                                                                                          |
| Privacy notice and terms reviewed by a lawyer                     | not done, owner-only | Pages exist at `/privacy`, `/terms`, `/cookies` (VERIFIED) but are our drafts; `docs/PRODUCTION_READINESS.md` lists "Legal review: Not done".                     |
| Native Arabic read of the interface                               | not done, owner-only | Listed in `docs/TASKS.md`; several strings still wait for a native reader.                                                                                        |
| Email (password reset, verification, notices)                     | not done             | No provider is connected. Today there is no password reset by email and no verification.                                                                          |
| Payments                                                          | not done, on purpose | There are none: the site takes no money and holds no card details.                                                                                                |
| Search engines allowed in (SEO / indexing)                        | not done, on purpose | Off by decision. Turn on `SITE_INDEXING` and switch the gate off only when every row here is done.                                                                |
| Error monitoring and an uptime monitor                            | not done             | None exists. A monitor on `/api/v1/health` must send the access code while the gate is on (accepted limit 9).                                                     |
| Tested backup restore                                             | not done, owner-only | Neon offers restore; nobody has tested one (VERIFIED in `docs/PRODUCTION_READINESS.md`). Test it on a branch before real data.                                    |
| Vercel Pro                                                        | not done, owner-only | REPORTED: the project is on Hobby, which is for non-commercial use. A commercial site needs a paid plan (UNVERIFIED here which plan terms apply; check Vercel).   |
| Domain                                                            | not done, owner-only | No custom domain is set up (REPORTED). The site uses the Vercel address.                                                                                          |
| Gemini paid tier with a spending cap before any real student text | not done, owner-only | No key is set (VERIFIED). A default 50,000-tokens-a-day cap is in the code, but the provider-side cap and a paid tier's data terms are the owner's to set.        |
| Gemini pilot (agents on)                                          | not done, on purpose | Agents are off until a pilot. A pilot starts with one agent and no real student text.                                                                             |
| Cookie decision                                                   | not done, owner-only | A `/cookies` page exists; the owner and the lawyer decide whether any analytics or consent banner is needed. Today nothing optional is loaded (UNVERIFIED audit). |
| Signed contracts with schools                                     | not done, owner-only | Needed before showing prices or taking applications on their behalf.                                                                                              |
| Photos only with written permission                               | not done, owner-only | Use no school photo until the school has agreed in writing.                                                                                                       |
| Irish accreditation wording (do not claim state recognition)      | partly done          | VERIFIED: the site says accreditations are the school's own claims and are not verified by us. A lawyer should confirm the exact wording for each school.         |
| Role-password rotation before real data                           | not done, owner-only | Change the database role passwords (and the Production secrets) so nothing used in testing reaches real data. Do it just before real families arrive.             |
| Production database holds no invented schools                     | partly done          | The 20 demo schools are archived (hidden), not deleted. Deleting them for good is an owner decision (see A).                                                      |
| A person watching support and admissions each day                 | not done, owner-only | `docs/PRODUCTION_READINESS.md` asks for this; the agents help but do not replace a person.                                                                        |

## Plain summary

- **Show partners privately:** the real catalogue (42 schools) is loaded and the demo schools are hidden. What remains is
  owner-side checking (the gate, an administrator sign-in, the live site) and a native Arabic read.
- **Public launch:** a long owner-and-professional list, none of it code. Do not set `SITE_INDEXING` or switch the gate off
  until every row in B is done.
- The code's own checks (tests, CI, security reviews) are green; that says the software does what we wrote, not that the
  business is ready.
