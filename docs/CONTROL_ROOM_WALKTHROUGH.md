# Control Room walkthrough (mock mode, on a Preview)

A click-by-click tour of the administrator side of #42 on a **Preview** deployment, with no AI key. "Mock mode" here means
the website's own agents are switched on (`AI_AGENTS_ENABLED=true`) but no Gemini key is set, so they answer in plain
wording and say so. Nothing here touches Production.

Labels: VERIFIED = read in this repository; REPORTED = the owner said it; UNVERIFIED = nobody has checked.

## Before you start (status, 26 Oct)

**Use a Preview that has its own database. Never the live one.** The plan: the Neon branch from the migration rehearsal
(PASS, run 40277996448) is renamed **`preview`**. It is **already at migration 0023**, so nothing needs migrating. Vercel's
**Preview** is then pointed at it. The taps are in `docs/PREVIEW_DATABASE.md`, "Route (i)" (on branch
`claude/migration-rehearsal` until it merges). A Preview build never migrates (VERIFIED: `prepare-database` skips every
non-Production build).

Do these first, in order:

1. Do Route (i) in `docs/PREVIEW_DATABASE.md`: rename the branch, reset its password, copy two strings, set the
   Preview-only database variables, redeploy. Its Step 5 shows Preview now uses `preview`.
2. In Vercel, Settings, Environment Variables, check these three still exist and are ticked **Preview only**:
   `ADMIN_2FA_KEY`, `ADMIN_BOOTSTRAP_TOKEN`, `CRON_SECRET`. Preview already had them from before. If one is missing, make
   a new one with the PowerShell blocks in `docs/PRODUCTION_CHECKLIST_42.md`. Never reuse a Production value.
3. Add `AI_AGENTS_ENABLED` = `true`, **Preview only**. This is mock mode. It never goes on Production.
4. Redeploy the Preview.

| Prerequisite                                                            | Status (26 Oct)                                                                            |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The `preview` Neon branch at 0023                                       | **Done** (rehearsal PASS), once the owner renames the branch. Rename itself: not done yet. |
| Vercel Preview pointed at `preview`                                     | **Not done yet.** Route (i), Step 3 and 4.                                                 |
| `ADMIN_2FA_KEY`, `ADMIN_BOOTSTRAP_TOKEN`, `CRON_SECRET` on Preview only | **Check they still exist** (UNVERIFIED).                                                   |
| `AI_AGENTS_ENABLED` = `true`, Preview only                              | **Not done yet.**                                                                          |

Once those four rows are done, the first administrator can be created on that Preview (Step 1 below).

If a Preview address asks for a browser username and password, that Preview has its own `SITE_ACCESS_CODE`: type any
username and that code. If it does not ask, the gate is off there (VERIFIED: it turns on in Preview only when a code of 16+
characters is set).

Never paste a value, a recovery code or an authenticator key into chat. Tell the session what you saw.

## Step 0: make an ordinary account

1. Open the Preview address, then **/register**.
2. Register with an email you can remember and a long password (save both in your password manager). No email arrives and
   none is needed: email is not connected, so registration does not wait for verification (VERIFIED in `auth.service`).

## Step 1: `/admin/bootstrap` (create the first administrator)

1. Open **/admin/bootstrap**.
2. **You should see:** the title "Create the first administrator" and fields "Email of your account", "Password of that
   account" and "Setup token". If you see "not found" instead, `ADMIN_BOOTSTRAP_TOKEN` is missing, shorter than 32
   characters, or the Preview was not redeployed after you added it.
3. Enter the email and password from Step 0 and the Preview's setup token. Click **Create administrator**.
4. **Tell me:** the exact sentence the page showed after you clicked, and nothing else.

## Step 2: the authenticator app

1. The next screen is "Set up your authenticator", with a key and a link "On this phone? Open it in your authenticator
   app". Use any authenticator app on your phone. Add the account by scanning or by typing the key.
2. Type the 6-digit code from the app into "Code from the app" and click **Confirm**.
3. **You should see:** "Save your recovery codes" with **ten** codes. Copy them to your password manager (**Copy all**),
   tick "I have saved my recovery codes", click **Go to sign-in**.
4. If you are interrupted (closed tab, dead phone): open **/admin/bootstrap** again with the same token and password within
   24 hours; it shows the setup again.
5. Sign in at **/admin/login**: email, password, then wait for the app to show a **new** code before typing it.
6. **Tell me:** "signed in", or the exact error sentence. If it says administrator sign-in is unavailable, `ADMIN_2FA_KEY` is
   missing or malformed on this Preview.
7. **Afterwards:** delete `ADMIN_BOOTSTRAP_TOKEN` from the Preview variables and redeploy. The token stops working once setup
   is finished, but remove it anyway.

## Step 3: `/admin/agents` (the Control Room)

1. Open **/admin/agents**.
2. **You should see:** the title "AI Agent Control Room", an Overview, a directory of Agents, Integration health, Recent
   activity and an approval queue.
3. At first it should show **"No AI agent is connected yet"**, with each agent planned or "Not running. No runtime is
   attached." That is the true picture, not a fault: an agent becomes connected only when it actually does work.
4. To make one agent connect (safe: no money, no real person): open **/advisor** on the Preview, ask the Sales Advisor one
   plain question (for example a destination and a budget), then go back to **/admin/agents**. The advisor should now show
   a last-activity time and **Recent activity** should show the request. Its answer is plain wording because there is no
   model key. Leave the "Live" strip on; the page refreshes by itself.
5. **Tell me:** whether the advisor changed from planned to having activity; whether Integration health says a model is not
   configured (it should); and any number or sentence that looks wrong.

## Is everything running? (D-0074)

The top of **/admin/agents** gives one verdict: **All running**, **Running, but needs attention**, **Stopped** or
**Switched off**, with the reasons in words. **Stopped** means the agents are switched on but no scheduler has called the
worker for over two hours.

To be told instead of having to look, point an uptime monitor at `/api/v1/agents/watch`. It answers one word and returns
HTTP 503 only for **Stopped**. While the access gate is on, the monitor must send the access code, the same as for
`/api/v1/health`.

## Step 4: `/admin/runtime` (named "Background work" in the menu)

1. Open **/admin/runtime**.
2. **You should see:** sections Worker, Platform control, Queue, "Model use today (UTC)", Findings, Scheduled checks and
   Recent jobs.
3. **Worker will say "Never run"**, with "No scheduler has ever called the worker". That is expected: the daily scheduled job
   in `vercel.json` is, as far as Vercel documents, run on Production deployments, not on Preview (UNVERIFIED here). It does
   not mean the site is broken; queued work simply waits.
4. **Model use today** should say "No model is configured. Agents use plain wording", with a daily token limit of 50,000
   marked as the built-in default.
5. **Platform control** has **Pause all background work**. You may press it, then **Resume background work**. Nothing is
   deleted either way.
6. **Findings** and **Scheduled checks** fill in only after a worker run, so "No open findings" and "No schedule exists yet"
   are normal here.
7. **Tell me:** the Worker status word, the Model use sentence, and whether Pause then Resume answered "Saved." or "That
   did not work and nothing changed."

## Step 5: `/admin/blockers` (the Blocker register)

1. Open **/admin/blockers**.
2. **You should see:** "Blocker register", a search box, an "All" / "Open only" filter and a list. Each blocker shows what is
   Missing, Why it is needed, Work that continues, the Proposed resolution, the Owner action, and what it Stops
   (Development, Testing, Integration or Production).
3. Try the search box and "Open only". You may change one blocker's status with a short note and **Save status**.
4. **Tell me:** how many blockers show under "Open only", and the title of any you disagree with or do not understand.

## What is NOT connected (plain statement)

- **Email:** nothing sends email. Registration, sign-in and every notice work without it, and no family, school or agency
  receives a message from this system.
- **Error monitoring:** none (no Sentry or similar). If the site fails on Preview or Production, nobody is alerted; you find
  out by looking.
- **Gemini key:** none is set. Every agent answers in plain wording and says so. No money is spent. Setting a key is a later
  decision, behind `AI_AGENTS_ENABLED` and a default 50,000-token daily limit.
- **A background scheduler on Preview:** the worker shows "Never run" there (Step 4).
- **A second administrator:** one administrator can propose, approve and apply a price change (accepted limit 5 in
  `docs/TASKS.md`).

## What could not be verified

- Nobody has clicked through this on a Preview with its own database; none exists yet. The "you should see" lines come from
  the page code and copy files of this branch (VERIFIED by reading), not from a screen.
- Authenticator apps and phone screens (UNVERIFIED).
- That Vercel skips cron jobs on Preview deployments (UNVERIFIED here).
