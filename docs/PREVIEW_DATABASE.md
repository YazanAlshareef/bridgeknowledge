# Give Preview its own database (so it stops sharing the live one)

Status labels: VERIFIED = read in this repository or a command output; REPORTED = the owner said it; UNVERIFIED = a Neon or
Vercel behaviour nobody has checked on this project. Nothing in this guide is run by Claude: the owner clicks, and never
pastes a connection string into chat.

## Why

REPORTED: Production and Preview use the same Neon database through the `POSTGRES_URL` family (and `DATABASE_URL` where
set). So a Preview of the integration branch (#42) reads the **live** database, which is at migration 0016 with the demo
schools. VERIFIED from the code: a Preview build migrates nothing (`prepare-database` skips every non-Production build),
and `PREVIEW_AUTO_MIGRATE` does not exist yet. Two bad outcomes follow if nothing changes: the #42 Preview breaks on the
admin pages (it needs migrations 0017-0023), and anyone who "fixes" that by migrating the shared database changes what
the live site reads.

## Two routes

|                                   | (i) One persistent `preview` branch                                             | (ii) A branch for every preview deployment                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| What it is                        | One copy of the database, named `preview`. All Previews use it.                 | Neon makes a new copy for each preview build and removes it later.                                                                         |
| Setup for a non-coder             | About 12 clicks, once.                                                          | A setting in the Neon-Vercel integration; fewer clicks, more moving parts. UNVERIFIED which exact option the project's integration offers. |
| What you see                      | Same data every time. You can sign in on Preview, close the tab, and come back. | A new empty-ish copy each time. An admin you created is gone on the next preview build.                                                    |
| Cost / limits                     | One extra branch. UNVERIFIED: the free plan's branch and storage limits.        | Many short-lived branches. UNVERIFIED: how fast they are cleaned up and whether the free limit is reached.                                 |
| Risk                              | You must remember it is shared among all Previews.                              | A leaked variable could name a different branch each time; harder to reason about.                                                         |
| Fits the first-admin walk-through | **Yes**: bootstrap once, authenticator set once.                                | **No**: the admin would vanish with the next build.                                                                                        |

**Recommendation for a non-coder: route (i).** It is stable, the first admin survives, and what you click is easy to check.
Route (ii) can come later if many people start testing at once.

## Route (i), click by click

Do the steps in order. Keep a password manager open; connection strings go there first.

**Part 1: make the branch (Neon)**

1. Open console.neon.tech and the project.
2. Click **Branches**, then **Create branch**.
3. Name: `preview`. Parent: the main branch (the one Production uses).
4. Data: if it offers a choice, take **current data** only if the live database holds **no real people's data** (REPORTED:
   only the demo schools so far; check this yourself). If real accounts exist, stop and ask: copying them into Preview is
   a privacy decision.
5. Create. Open the new `preview` branch and click **Connect**.
6. Copy the **pooled** string and the **direct (unpooled)** string for the `neondb` database into the password manager.
   Label them `preview-pooled` and `preview-direct`.

**Part 2: point Preview at it (Vercel)**

1. Vercel > your project > **Settings** > **Environment Variables**.
2. Find the rows that hold the database: `POSTGRES_URL`, `POSTGRES_URL_NON_POOLING`, `DATABASE_URL`,
   `DATABASE_URL_UNPOOLED` (and any other `POSTGRES_*` / `PG*` rows the Neon integration added). Write their names and the
   environments ticked on each; no values.
3. For each of those rows click the **...** menu > **Edit**. **Untick Preview** (leave Production ticked), then save. If a row is
   greyed out as "managed by an integration", use the integration's own page instead: **Storage** > the Neon database >
   **Settings** / **Projects**, and untick **Preview** for this project there. UNVERIFIED: the exact label depends on the
   integration version.
4. Click **Add New** for each name above, with the same **Key**, **Value** = the matching `preview-pooled` or `preview-direct` string
   (pooled for `POSTGRES_URL` and `DATABASE_URL`, direct for the `..._NON_POOLING` / `..._UNPOOLED` rows), and
   **Environments: Preview only**. Turn **Sensitive** on. Save.
5. Do **not** touch the Production-ticked rows. They stay as they are.
6. **Deployments** > the newest Preview of `claude/integration-v1` > **...** > **Redeploy**.

**Part 3: check it worked (what you should see)**

- The Preview build log has `[prepare-database] Skipped: not a Vercel production build (VERCEL_ENV=preview)` (until
  auto-migrate exists, below).
- Open the Preview address: the pages load. Admin pages say the database is not up to date until the branch is migrated
  (the next section).
- Open the **Production** address: nothing changed there.
- In Neon, the `preview` branch is the one showing activity from the Preview; the main branch shows none.
- Tell the session only: "Preview now has its own branch" and which rows you changed (names and tick boxes, not values).

## Getting the new tables onto the `preview` branch

Until auto-migrate exists, migrate the `preview` branch (not the main one) the same way as the rehearsal: with
`docs/MIGRATION_REHEARSAL.md`, using the `preview` branch's **direct** string as `REHEARSAL_DATABASE_URL`. That script
accepts a branch that is exactly at migration 0016 and applies 0017-0023 to it only.

## `PREVIEW_AUTO_MIGRATE`: the limits it must have (design only; NOT built, NOT enabled)

When it is built it must do nothing unless **all** of these hold, and fail the build loudly, in plain words, otherwise:

1. `VERCEL_ENV` is exactly `preview`. A Production build never reads the flag, even if it leaks into Production.
2. `PREVIEW_AUTO_MIGRATE` is exactly `1` (Preview only in Vercel).
3. The database host equals `PREVIEW_DATABASE_HOST`, a non-secret value the owner sets (Preview only) to the `preview` branch's
   host. A Preview build cannot see Production's values, so the guard has to be an allow-list of the one host it may
   migrate, not a block-list. A mistyped or empty value stops it. (A Neon connection string does not carry the branch
   name, so the host is the check; UNVERIFIED that the host changes per branch, which is how Neon is documented to work.)
4. It takes the same deploy advisory lock that Production builds use, so two Previews cannot migrate at once.
5. It applies only forward migrations (never drops, never resets) and never loads the demo schools into a database that
   already has migrations.
6. It prints one line saying what it did, with the host masked.

**What you will see when it works:** the Preview build log has
`[prepare-database] Preview: 7 migrations applied to ep-prev…neon.tech; catalogue already has schools, left as it is.`
and the admin pages open. **What you see when a guard stops it:** the Preview build fails with a sentence naming the guard
(for example "PREVIEW_DATABASE_HOST does not match this database"); Production is unaffected.

## What could not be verified

- Everything about Neon's and Vercel's screens and limits above marked UNVERIFIED.
- That Production and Preview in fact share one database (REPORTED by the owner; consistent with the build log).
- Nothing was run against Neon or Vercel.
