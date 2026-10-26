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

## Route (i), click by click (the rehearsal branch becomes `preview`)

**The plan (26 Oct):** the Neon branch made for the migration rehearsal is already at migration 0023 and holds a copy of
the live data (20 demo schools, 0 users). VERIFIED by the rehearsal run 40277996448 (journal 0000-0023, 24 of 24). Do **not**
delete it. Rename it `preview` and point Vercel's **Preview** at it. No second migration run is needed.

Labels: VERIFIED = read in this repository or a run log; UNVERIFIED = a Neon or Vercel screen or behaviour nobody has
checked on this project. Nothing here is run by Claude. Never paste a connection string or a password into chat.

### Before you tap: three facts

- **Only one variable matters to Preview.** VERIFIED in `src/lib/env.ts`: the site reads `DATABASE_URL`, or
  `POSTGRES_URL` when `DATABASE_URL` is absent. The direct (unpooled) one is read only by the Production build step that
  migrates; a Preview build migrates nothing (VERIFIED in `scripts/prepare-database.ts`). Step 3 still has you set the
  pair, so no live address is left in Preview.
- **Ignore these. Nothing reads them** (VERIFIED by searching `src`, `scripts` and `drizzle.config.ts`):
  `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NO_SSL`, `POSTGRES_HOST`, `POSTGRES_USER`, `POSTGRES_PASSWORD`,
  `POSTGRES_DATABASE`, and every `PG*` name. Leave them alone.
- **Trap.** If `DATABASE_URL` exists and has **Preview** ticked, it **wins** over `POSTGRES_URL`. A Preview that still
  sees the old `DATABASE_URL` reads the **live** database. That is why Step 3 says to look at all four names.

### Step 1. Rename the Neon branch

1. Open **console.neon.tech**, open your project.
2. Tap **Branches**.
3. Find the branch made for the rehearsal. Do not touch the one named `main` (or `production`).
4. Tap its **...** menu, then **Rename**.
5. Type `preview`, save.
6. Check: two branches now. One is `preview`. The old main one has the same name as before.

### Step 1b. Give `preview` its own password (do this now)

A branch starts with the **same role and password as the branch it was copied from** (UNVERIFIED but documented by Neon).
So the string you used for the rehearsal may also open the **live** database. A new password on `preview` fixes that.

1. Open the `preview` branch.
2. Tap **Roles & Databases** (UNVERIFIED label).
3. Next to the role, tap **Reset password**.
4. Do **not** copy it from this pop-up. Go to Step 2 and copy the strings after.
5. Check: the main branch's roles screen is untouched. Do not reset anything there.

### Step 2. Copy the two strings

1. On the `preview` branch, tap **Connect**.
2. Choose the `neondb` database and the role.
3. Switch **Connection pooling** on. Copy the string. Paste it into your password manager as `preview-pooled`.
4. Switch **Connection pooling** off. Copy the string. Paste it as `preview-direct`.
5. Check: `preview-pooled` has `-pooler` in its address, `preview-direct` does not.
6. Check: the address in both is **not** the live one. The live one is what Production uses.

### Step 3. Vercel: Preview-only variables

Open Vercel, your project, **Settings**, **Environment Variables**. Do the table for each of these four names that exists
(most projects have two):

| Name                       | Value to use     |
| -------------------------- | ---------------- |
| `POSTGRES_URL`             | `preview-pooled` |
| `POSTGRES_URL_NON_POOLING` | `preview-direct` |
| `DATABASE_URL`             | `preview-pooled` |
| `DATABASE_URL_UNPOOLED`    | `preview-direct` |

1. Tap **Settings**, then **Environment Variables**.
2. Search the list for `DATABASE_URL`. Write down which of the four names exist, and which environments each shows
   (Production, Preview, Development). Names and ticks only. No values.
3. Take the first name that exists. Tap **...** then **Edit**.
4. **Untick Preview.** Leave Production ticked. Save.
5. If it is greyed out ("managed by an integration"): open **Storage**, the Neon database, **Settings** or **Projects**,
   and untick **Preview** for this project there (UNVERIFIED label). Then carry on.
6. Tap **Add New**.
7. **Key**: the same name.
8. **Value**: the matching string from the table.
9. **Environments**: tick **Preview** only.
10. Turn **Sensitive** on. Save.
11. Repeat 3 to 10 for each other name that exists.
12. Do **not** touch rows that are ticked for Production only.
13. Check: each name that existed now shows **two** rows. One says Production. One says Preview.

### Step 4. Redeploy the #42 Preview

1. Tap **Deployments**.
2. Find the newest row for the branch `claude/integration-v1`. Its label says **Preview**.
3. Tap **...** then **Redeploy**.
4. Wait for **Ready**.
5. Check: the build log has `[prepare-database] Skipped: not a Vercel production build (VERCEL_ENV=preview)`. That is
   correct. It means nothing migrated. The database was already at 0023.

### Step 5. Check that Preview uses `preview`, and Production did not change

1. Open the **Preview** address. The pages load.
2. Add `/api/v1/health` to the end of the address. It should say `ok`.
3. Add `/admin/login`. You should see the sign-in form (not an error). On the live database, which is at 0016, it could not.
4. In Neon, open the `preview` branch, tap **Monitoring** (UNVERIFIED label). Activity should appear now. The main branch
   should show none from this.
5. Open the **Production** address. It loads as before (and still asks for the access code).
6. In Vercel, the rows ticked **Production** have the same names and the same tick boxes as before Step 3.
7. Tell the session: "Preview uses its own branch", and which names you changed. Names and ticks only. Never values.

### Step 6. Tidy up (GitHub)

1. GitHub, the repository, **Settings**, **Secrets and variables**, **Actions**.
2. Delete the secret `REHEARSAL_DATABASE_URL`.
3. Delete the variable `REHEARSAL_PRODUCTION_HOST`.
4. If you made a GitHub "environment" for the rehearsal, delete it too.
5. Do not delete the Neon branch. It is `preview` now.

### What this does not do

- A Preview build never migrates (VERIFIED). A future migration (0024 or later) is **not** applied to `preview` by itself.
  Until `PREVIEW_AUTO_MIGRATE` exists (below), a session reruns the rehearsal-style script against it.
- Nothing stops a Preview from being pointed at the live database by mistake. That is why Step 5 exists.
- `preview` holds a **copy** of the live data as of the rehearsal. It drifts from live. For the Control Room walkthrough that
  does not matter.
- Anyone who registers on Preview writes to `preview` only (see Step 5, checks 1 to 3).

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
