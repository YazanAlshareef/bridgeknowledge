# Master overhaul programme: revalidated findings and ranked plan

Written 2026-12-14 from the master brief (`/mnt/project-files/uploads/bridge-knowledge-master-development-prompt.md`).
Evidence below is from the live site `https://bridgeknowledge-nine.vercel.app` (public JSON API and the Arabic HTML fetched with
curl, no browser), from `main` at `01efe20`, and from local test runs. **No real-browser check was run in this cycle.**

## Canonical URL

`-nine` answers 200; health reports 49 published and 20 archived schools. `-five` (the GitHub homepage field) answers
`DEPLOYMENT_NOT_FOUND`. Changing the repository homepage field is owner-only.

## Known findings, revalidated

| Finding in the brief                                                                           | Status on 2026-12-14                                                                                 | Evidence                                   |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| School photos missing                                                                          | **Still open**: 0 of 49 schools have a cover image                                                   | `/api/v1/schools` `coverImageUrl` all null |
| Arabic pages show English names                                                                | **Fixed for cities** (PR 107). Course notes stay English, labelled "بالإنجليزية فقط" by design       | live Arabic school page                    |
| Compare shows "Not specified"                                                                  | **Still open**: `compare-copy.ts:49`. Only 11 of 49 schools publish lessons per week, 2 publish ages | API fields                                 |
| Missing school facts                                                                           | **Open**: lessons per week 11/49, age range 2/49, entry level 0/49                                   | API                                        |
| Accreditation                                                                                  | 20 of 49 list one; all are labelled as the school's own claim                                        | live page text                             |
| Start dates / admission copy                                                                   | Handled honestly ("لم ينشره المعهد")                                                                 | live page                                  |
| Demo visa/flight steps too early, 404 without JS, loading boundaries, withdrawn journey states | **Not re-checked** (need a signed-in browser run)                                                    | none                                       |

## Ranked backlog

1. **Compare: replace "Not specified" with "Not published by the school" and hide rows unknown for every school compared.** Small, safe, tested. Owner: Haiku with Sonnet review.
2. **Real-browser audit** at the brief's viewports in English and Arabic, light and dark (no-JS 404, loading states, overflow). Needs a browser session; record in `docs/design/LIVE_SITE_AUDIT.md`.
3. **Signed-in checks** (application page demo steps, withdrawn/rejected journey) on a local seeded database.
4. **School facts from official pages** (lessons per week, ages). Needs the school's own page and a reachable network; cloud egress blocks most school sites. Sonnet only for data loads.
5. **Photos**: more open-licence city photos (needs Wikimedia allowed in the cloud settings). School photos wait for written permission.
6. Native Arabic review: summaries, the 18 city names, new copy.

## Owner-only (not for this programme to do)

Change the GitHub homepage field to `-nine`; school photo permissions and price-list emails; native Arabic reader; lawyer
review; domain, email and monitoring; indexing and access-gate decisions.

## Process notes

- Integration tests need `pnpm db:seed` after `pnpm db:migrate` on a fresh local database, or about 24 tests fail on missing seed rows.
- E2E takes about 15 minutes in CI; do not wait on it before pushing the next small unit of work on a separate branch.
- The Monitor agent from the project instructions was not started this cycle (one small PR). Start it before the next multi-PR cycle.
