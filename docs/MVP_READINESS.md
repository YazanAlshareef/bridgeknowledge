# MVP readiness (no spin)

One page. Two different questions, answered separately. Status is as of 26 Oct 2026, on `claude/integration-v1`.

Labels: VERIFIED = read in this repository; REPORTED = someone told us; UNVERIFIED = nobody has checked. Status words:
**done**, **not done**, **owner-only** (only the owner or a professional can do it; the code cannot).

## A. Ready to SHOW partner schools privately?

**Not yet.** The code is close; the data and the deployment are not. What "privately" means: the access gate on, a real
catalogue, an administrator who can sign in.

| Item                                                                            | Status                | One line                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Access gate (HTTP Basic code; the site is closed to everyone else)              | done in code          | VERIFIED: on by default in Production, fails closed. **Not done:** the owner has not set `SITE_ACCESS_CODE` in Production.                                                                                          |
| Search engines kept out                                                         | done                  | VERIFIED: `SITE_INDEXING` unset means `noindex` and a disallow-all robots file.                                                                                                                                     |
| #42 merged and deployed                                                         | not done              | Waiting on: migration rehearsal PASS, the owner's Production variables, the demo-school decision, and the exact words `APPROVE MERGE`.                                                                              |
| Migrations 0017 to 0026 on the live database                                    | not checked from here | Applied by the Production build on each deploy (D-0025); 0026 (one small table) goes in with the catalogue load. **No GitHub secret or variable is needed for any of it**: the rehearsal workflow is gone (D-0067). |
| Administrator login                                                             | done in code          | VERIFIED by CI and tests; **not done** on a real database: no first administrator exists, and nobody has used a real authenticator app (`docs/CONTROL_ROOM_WALKTHROUGH.md`).                                        |
| Preview with its own database (to try everything without touching the live one) | not done, owner-only  | Guide: `docs/PREVIEW_DATABASE.md` (on `claude/migration-rehearsal`). The owner clicks it in Neon and Vercel.                                                                                                        |
| Real catalogue of 4 verified schools, English and Arabic                        | not done              | REPORTED as researched on `claude/catalogue-v0-research`; **not loaded**. The live database holds 20 invented demo schools (REPORTED). Loading is a separate, approved step.                                        |
| The 20 demo schools handled                                                     | not done, owner-only  | Plan: archive, not delete, when the real catalogue loads. The owner decides first.                                                                                                                                  |
| Arabic pages usable                                                             | done in code          | VERIFIED: the site is built English and Arabic, right-to-left, with tests. **Not done:** a native Arabic read of the newer strings (see below).                                                                     |
| Each school's facts confirmed by that school                                    | not done, owner-only  | The catalogue says what is verified and how. A partner will check their own page first; expect corrections.                                                                                                         |

**Missing for a private partner demo, in order:** owner sets the Production variables; owner decides on the demo schools;
rehearsal passes; merge; first administrator created; the 4-school catalogue loaded and checked by someone who reads Arabic.

## B. Ready for PUBLIC launch?

**No.** Every row below must be "done" before real families or real student text.

| Item                                                              | Status               | One line                                                                                                                                                          |
| ----------------------------------------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Legal entity (a company that can sign contracts and hold data)    | not done, owner-only | Nothing in the code can stand in for it.                                                                                                                          |
| Privacy notice and terms reviewed by a lawyer                     | not done, owner-only | Pages exist at `/privacy`, `/terms`, `/cookies` (VERIFIED) but are our drafts; `docs/PRODUCTION_READINESS.md` lists "Legal review: Not done".                     |
| Native Arabic read of the interface                               | not done, owner-only | Listed in `docs/TASKS.md`; several strings still wait for a native reader.                                                                                        |
| Email (password reset, verification, notices)                     | not done             | No provider is connected. Today there is no password reset by email and no verification.                                                                          |
| Error monitoring and an uptime monitor                            | not done             | None exists. A monitor on `/api/v1/health` must send the access code while the gate is on (accepted limit 9).                                                     |
| Tested backup restore                                             | not done, owner-only | Neon offers restore; nobody has tested one (VERIFIED in `docs/PRODUCTION_READINESS.md`). Test it on a branch before real data.                                    |
| Vercel Pro                                                        | not done, owner-only | REPORTED: the project is on Hobby, which is for non-commercial use. A commercial site needs a paid plan (UNVERIFIED here which plan terms apply; check Vercel).   |
| Domain                                                            | not done, owner-only | No custom domain is set up (REPORTED). The site uses the Vercel address.                                                                                          |
| Gemini paid tier with a spending cap before any real student text | not done, owner-only | No key is set (VERIFIED). A default 50,000-tokens-a-day cap is in the code, but the provider-side cap and a paid tier's data terms are the owner's to set.        |
| Cookie decision                                                   | not done, owner-only | A `/cookies` page exists; the owner and the lawyer decide whether any analytics or consent banner is needed. Today nothing optional is loaded (UNVERIFIED audit). |
| Signed contracts with schools                                     | not done, owner-only | Needed before showing prices or taking applications on their behalf.                                                                                              |
| Photos only with written permission                               | not done, owner-only | Use no school photo until the school has agreed in writing.                                                                                                       |
| Irish accreditation wording (do not claim state recognition)      | partly done          | VERIFIED: the site says accreditations are the school's own claims and are not verified by us. A lawyer should confirm the exact wording for each school.         |
| Role-password rotation before real data                           | not done, owner-only | Change the database role passwords (and the Production secrets) so nothing used in testing reaches real data. Do it just before real families arrive.             |
| Production database holds no invented schools                     | not done, owner-only | Same decision as in A.                                                                                                                                            |
| A person watching support and admissions each day                 | not done, owner-only | `docs/PRODUCTION_READINESS.md` asks for this; the agents help but do not replace a person.                                                                        |
| Agents switched on                                                | not done, on purpose | Off until a pilot. A pilot starts with one agent and no real student text.                                                                                        |

## Plain summary

- **Show partners privately:** a short list of owner actions and one data load away. Nothing is deployed yet.
- **Public launch:** a long owner-and-professional list, none of it code. Do not set `SITE_INDEXING` or switch the gate off
  until every row in B is done.
- The code's own checks (tests, CI, security reviews) are green; that says the software does what we wrote, not that the
  business is ready.
