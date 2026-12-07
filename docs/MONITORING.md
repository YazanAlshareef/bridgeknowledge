# Monitoring: error reports and an uptime check

Two things tell someone the live site is broken before a visitor does. Both
need a one-time setup by the owner; the code side is done (D-0072).

## 1. Error reports (Sentry)

**What the code does.** When `SENTRY_DSN` is set, every unexpected server
error is sent to Sentry: a page or layout that fails to render, an API route
that crashes, a server action, the proxy. Without it nothing is sent and errors
only reach the Vercel function logs, as before.

- Sent: the error type, a **redacted** message (emails, tokens and card-shaped
  numbers removed), stack frames, the request method and path, the route
  pattern (`/schools/[slug]`), the deploy (`VERCEL_ENV`, commit) and the
  **Reference** code a visitor sees on the error page (`digest`).
- Never sent: query strings, headers, cookies, request bodies, who was signed
  in. A failed database query is sent as "database query failed" with its
  Postgres code only, never the SQL or its values.
- Expected errors are not reported: a 404, a validation error, a refused
  sign-in. Only faults on our side.
- Not covered: errors that happen only in the visitor's browser. Server errors
  are where data problems show up; browser reporting can be added later, and
  would need a Content-Security-Policy change.
- At most 30 reports a minute per server instance, so a loop cannot use up the
  monthly quota. Sending never takes more than two seconds and never breaks the
  request.

**Setup (owner, about 10 minutes):**

1. Make a free account at <https://sentry.io>, create a project, platform
   **Next.js** or **Node.js** (either works; you will not install its SDK).
   Choose the EU data region if most users are in the EU or Gulf and you prefer
   it; the DSN tells the code where to send.
2. Copy the project's **DSN** (Settings → Client Keys). It looks like
   `https://<key>@o123.ingest.<region>.sentry.io/456`.
3. In Vercel: **Settings → Environment Variables → `SENTRY_DSN`**, tick
   Production (and Preview if you want preview errors too). Redeploy.
4. In Sentry, set an alert: **Alerts → Create → Issues → "A new issue is
   created"**, notify by email. Sentry's free plan has a monthly event limit;
   check the current figure on its pricing page.
5. Check it works: in Sentry the first real error appears under **Issues**,
   tagged with `environment: production`. If you want to see one on purpose,
   set `SENTRY_DSN` on a **Preview** deployment whose `DATABASE_URL` is wrong:
   every page fails and each failure is reported.

The DSN only lets someone _send_ events to your project, but keep it in Vercel
rather than in the repository anyway.

## 2. Uptime check on `/api/v1/health`

`GET /api/v1/health` answers **200** when the database answers and every
migration is applied, and **503** otherwise (`README.md`, "Deploying"). The
body starts `{"data":{"status":"ok"`. It reads no personal data.

While the access gate is on (D-0053), the endpoint is behind the same code as
every page, so the monitor must send it. Any username works; the code is the
password. Most monitors accept HTTP Basic credentials, either in a field for
them or in the address:

```
https://monitor:<SITE_ACCESS_CODE>@<your-site>/api/v1/health
```

**Setup (owner, about 5 minutes):**

1. Pick an uptime service that supports HTTP Basic authentication (or custom
   request headers) on the plan you choose. Check that on its pricing page:
   on some services it is a paid feature.
2. New HTTP monitor: the address above, every 5 minutes, alert when the status
   is not 200. If it offers a keyword check, also require `"status":"ok"`.
3. Alert to your email (and phone, if offered).
4. Pause it and resume it once to see that an alert arrives.

**Why not a GitHub Actions schedule?** GitHub does not keep to the schedule:
this repository's worker workflow asks for a run every 5 minutes and, in the
week to 6 Dec 2026, ran a few times a day (runs at 23:07, 04:15, 13:27 and
21:24 UTC on 4 to 5 Dec). An outage could go unnoticed for hours. The
repository is also private, so every run counts against the Actions minutes
allowance. A dedicated monitor is the reliable option.

**When the code changes:** the code is a shared secret. If you change
`SITE_ACCESS_CODE`, change it in the monitor too, or it will alert. When the
gate is switched off at launch, remove the credentials from the monitor.

## 2a. Agent watchdog on `/api/v1/agents/watch` (D-0074)

Add a second monitor, set up the same way as the health check above (same access code while the gate is on). It answers
`{"data":{"status":"ok"}}` (or `attention`, `off`) with HTTP 200, and HTTP 503 with `down` only when the agents are
switched on and the worker has not run for over two hours. Alert on the status code. While `AI_AGENTS_ENABLED` is not
`true` it answers `off` with 200, so it stays quiet until the agents are switched on. The reasons are on `/admin/agents`.

## 3. What to do when something fires

1. Open `/api/v1/health` and read `checks` (the table in `README.md`,
   "If the deployed site shows...").
2. Open the Sentry issue: the route, the deploy (commit) and the time. Match a
   visitor's **Reference** code with the `digest` tag.
3. If a deploy caused it, roll back in Vercel. If data was damaged, follow
   `docs/BACKUP_RESTORE.md`, section B.
