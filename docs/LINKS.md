# Owner links

Short. Tap the link, do the one thing next to it.

Labels: **REPORTED** = given to the builder by the prompt writer, not opened by the builder. **UNVERIFIED** = a guess from a
pattern; nobody has opened it. Nothing here was opened from the builder's side (it has no access to your Vercel).

## Bookmark these 3

1. **Admin (Preview, #42):** https://bridgeknowledge-git-claude-integration-v1-yazanalshareef.vercel.app/admin/agents
2. **Sign in as administrator:** https://bridgeknowledge-git-claude-integration-v1-yazanalshareef.vercel.app/admin/login
3. **Live site (old code):** https://bridgeknowledge-nine.vercel.app

All three REPORTED. If one does not open, tell the session what the page said. Never the password or a code.

## 1. The admin link that does not change (Preview of #42)

This address stays the same for every new deploy of the branch `claude/integration-v1`. REPORTED.

| What                  | Link                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------- |
| Control Room          | https://bridgeknowledge-git-claude-integration-v1-yazanalshareef.vercel.app/admin/agents |
| Administrator sign-in | https://bridgeknowledge-git-claude-integration-v1-yazanalshareef.vercel.app/admin/login  |

Steps:

1. Tap the link.
2. If Vercel asks you to sign in, sign in to **Vercel** first. (REPORTED: previews are behind Vercel login.)
3. Then the site's own sign-in: email, password, then the code from your authenticator app.
4. You should see the Control Room (`/admin/agents`).

Stuck? `docs/CONTROL_ROOM_WALKTHROUGH.md` has the first-time steps.

## 2. The public Preview home

https://bridgeknowledge-git-claude-integration-v1-yazanalshareef.vercel.app (REPORTED)

The home page of the #42 Preview. It uses the Preview's own database once `docs/PREVIEW_DATABASE.md` (Route (i)) is done.

## 3. The live site (Production)

https://bridgeknowledge-nine.vercel.app (REPORTED)

- It runs **old code**. #42 is not merged.
- It is hidden from search engines.
- There is **no `/admin`** there until #42 merges.

## 4. After #42 merges

Only after the owner says `APPROVE MERGE` and the checklist is done (`docs/PRODUCTION_CHECKLIST_42.md`).

1. The admin link becomes: **\<the Production address\>/admin/login**.
2. The whole site is behind the access code: the browser asks for a username and password. Type **any username**, and
   `SITE_ACCESS_CODE` as the **password**.
3. Then the site's own sign-in and the authenticator code, as above.

## 5. Other Previews (patterns, nobody has opened them)

A Vercel Preview address follows the branch name. Both are **UNVERIFIED**:

| Branch                      | Pattern                                                                         | Status                                             |
| --------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------- |
| `claude/design-v2` (design) | https://bridgeknowledge-git-claude-design-v2-yazanalshareef.vercel.app          | UNVERIFIED. Exists only once the branch is pushed. |
| `claude/control-room-track` | https://bridgeknowledge-git-claude-control-room-track-yazanalshareef.vercel.app | UNVERIFIED. Add `/admin/agents`.                   |

A Preview of a different branch reads the database variables that are not branch-scoped. Until the owner sets the same
Preview-only database overrides for that branch (`docs/PREVIEW_DATABASE.md`, Route (i)), it may read the **live**
database. Do not sign in as an administrator on such a Preview.

## 6. Where each document lives

On the branch `claude/integration-v1` (the #42 branch):

| Document                                                          | What it is for                                    |
| ----------------------------------------------------------------- | ------------------------------------------------- |
| [`docs/PRODUCTION_CHECKLIST_42.md`](PRODUCTION_CHECKLIST_42.md)   | Production variables, steps, checks, rollback.    |
| [`docs/CONTROL_ROOM_ACCESS.md`](CONTROL_ROOM_ACCESS.md)           | Which admin pages exist and what you see today.   |
| [`docs/CONTROL_ROOM_WALKTHROUGH.md`](CONTROL_ROOM_WALKTHROUGH.md) | Click-by-click first sign-in and tour.            |
| [`docs/MVP_READINESS.md`](MVP_READINESS.md)                       | Done / not done / owner-only for demo and launch. |
| `docs/LINKS.md`                                                   | This page.                                        |

On the branch `claude/migration-rehearsal` (not merged yet):

| Document                      | What it is for                                                  |
| ----------------------------- | --------------------------------------------------------------- |
| `docs/PREVIEW_DATABASE.md`    | Give Preview its own database: Route (i), short taps.           |
| `docs/MIGRATION_REHEARSAL.md` | How the migration rehearsal works (it passed, run 40277996448). |

On GitHub: https://github.com/YazanAlshareef/bridgeknowledge/blob/claude/integration-v1/docs/ (REPORTED path form; the
rehearsal documents are under `.../blob/claude/migration-rehearsal/docs/`).
