# Owner links

Short. Tap the link, do the one thing next to it. Status is as of **10 Nov 2026**, on `main` (`b81cf9b`).

> **2026-12-14 correction (VERIFIED by request):** `https://bridgeknowledge-nine.vercel.app` answers HTTP 200 and its health check
> reports 49 published and 20 archived schools. `https://bridgeknowledge-five.vercel.app`, the address in the GitHub repository's
> "homepage" field, answers `DEPLOYMENT_NOT_FOUND`. **`-nine` is the live site.** The repository homepage field is an owner-only
> GitHub setting and still needs changing. The 401 access-gate text below is older than this check: the site was open when checked.

Labels: **VERIFIED** = the path exists in this repository. **REPORTED** = given to the builder by the prompt writer or the
owner, not opened by the builder (it has no access to your Vercel or Neon). **UNVERIFIED** = a guess from a pattern;
nobody has opened it.

## Bookmark these 4

1. **Live site:** https://bridgeknowledge-nine.vercel.app (VERIFIED on 2026-11-10: it answers HTTP 401 "This site is
   private" with a Basic realm). The site is private: the browser asks for the access code first. Type **any username**
   and `SITE_ACCESS_CODE` as the **password**.
2. **Health check:** https://bridgeknowledge-nine.vercel.app/api/v1/health. **It is not reachable without the code** (VERIFIED:
   HTTP 401): sign in to the site first, then open it. It shows the database and migration status and, since the
   catalogue load, `catalogue.publishedSchools` and `catalogue.archivedSchools` (two whole numbers; the owner reported
   42 and 20 on 2026-11-10, with the database and migrations `ok`).
3. **Administrator sign-in:** https://bridgeknowledge-nine.vercel.app/admin/login (the path VERIFIED in the code; the
   host VERIFIED as above). Then email, password and the code from your authenticator app. Once `ADMIN_HOST` is set (D-0075,
   [`docs/ADMIN_HOST.md`](ADMIN_HOST.md)), the admin area moves to that address and this link answers "page not found".
4. **The catalogue-load runbook:** https://github.com/YazanAlshareef/bridgeknowledge/blob/main/docs/catalogue/LOAD_RUNBOOK.md
   (path VERIFIED on `main`).

If one does not open, tell the session what the page said. Never the password or a code.

## The catalogue (what is loaded, what is next)

All paths VERIFIED on `main`.

| What                                                        | Link                                                                                                                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| How to run a load, and the **next load, short path**        | [`docs/catalogue/LOAD_RUNBOOK.md`](catalogue/LOAD_RUNBOOK.md)                                                                   |
| Validation report (what was checked in the data)            | [`docs/catalogue/VALIDATION_REPORT.md`](catalogue/VALIDATION_REPORT.md)                                                         |
| Spot-check (pages re-read, figures confirmed)               | [`docs/catalogue/SPOTCHECK.md`](catalogue/SPOTCHECK.md)                                                                         |
| **NEXT_BATCH:** schools still waiting, and the 2027 re-read | [`docs/catalogue/NEXT_BATCH.md`](catalogue/NEXT_BATCH.md) (section D: prices to re-read on or after 1 January 2027)             |
| Price-list email templates (need your approval first)       | [`data/catalogue/REQUEST_PRICE_LISTS.md`](../data/catalogue/REQUEST_PRICE_LISTS.md)                                             |
| The data file that was loaded                               | [`data/catalogue/schools.merged.json`](../data/catalogue/schools.merged.json) (sha256 `967cfdce…c93cb` at `b81cf9b`, as loaded) |
| Why the load runs inside the Vercel deploy                  | `docs/DECISIONS.md` D-0067 (and D-0064 for the importer)                                                                        |

## Where each document lives

| Document                                                          | What it is for                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------ |
| [`docs/TASKS.md`](TASKS.md)                                       | **The owner's to-do list is at the top**, in plain words.          |
| [`docs/MVP_READINESS.md`](MVP_READINESS.md)                       | Done / not done / owner-only for a private demo and public launch. |
| [`docs/PRODUCTION_CHECKLIST_42.md`](PRODUCTION_CHECKLIST_42.md)   | Production variables, steps, checks, rollback (written for #42).   |
| [`docs/CONTROL_ROOM_ACCESS.md`](CONTROL_ROOM_ACCESS.md)           | Which admin pages exist and what you see today.                    |
| [`docs/CONTROL_ROOM_WALKTHROUGH.md`](CONTROL_ROOM_WALKTHROUGH.md) | Click-by-click first sign-in and tour.                             |
| [`docs/AI_HANDOFF.md`](AI_HANDOFF.md)                             | The history: who built what, newest entry first.                   |
| `docs/LINKS.md`                                                   | This page.                                                         |

On GitHub, every file above is at
https://github.com/YazanAlshareef/bridgeknowledge/blob/main/docs/ followed by the file name (VERIFIED path form on `main`).

## Older links (REPORTED earlier, not re-checked)

#42 is merged into `main` (VERIFIED), so the Preview of the branch `claude/integration-v1` may no longer exist. These came
from the 26 Oct version of this page. Do not rely on them.

- Preview home: https://bridgeknowledge-git-claude-integration-v1-yazanalshareef.vercel.app (REPORTED, UNVERIFIED now).
- A Preview of any other branch may read the **live** database unless it has its own database variables
  (`docs/PREVIEW_DATABASE.md`, which was on `claude/migration-rehearsal`). Do not sign in as an administrator on such a
  Preview.
