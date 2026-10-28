# Pilot: run exactly one agent (Marketing), safely

Written 2026-10-28 on branch `claude/pilot-and-catalogue-plans` (based on `claude/integration-v1` at `ceb9404`).
Docs only. No code, migration or setting was changed. Labels: **VERIFIED** = I read the code in this repo and
quote it. **REPORTED** = someone said it, or the vendor documents it. **UNVERIFIED** = nobody checked.

## TL;DR

1. **A premise in the request is false today.** The Marketing agent does **not** call Gemini. It fills a fixed
   template from catalogue facts (`marketing.service.ts` `prepare()`: "Fixed wording, no price, no ranking, no model").
   A first pilot therefore needs **no Gemini key at all**. VERIFIED.
2. The pilot is: `AI_AGENTS_ENABLED=true` on **Preview only**, a staff member clicks "prepare", a draft appears, a
   person approves it, a person posts it by hand. Nothing is sent. Nothing is published by the platform. VERIFIED.
3. `AI_AGENTS_ENABLED=true` also switches on the **public Sales Advisor** (`/api/v1/advisor`, no login). Before you
   flip it, disable that agent in the Control Room. This is the main risk. VERIFIED.
4. The off switch exists in layers. The fast one is an in-app **Pause** on the agent page. Nothing needs a
   redeploy. VERIFIED.
5. Missing today: a daily "what did it do" summary (the pages exist, the digest does not), and a Gemini-reworded
   draft (only needed if you want a model in the pilot). Both are listed as small tasks below.

## 1. What the Marketing agent really does today (VERIFIED)

| Question                        | Answer                                                                                                                                           | Where                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Does it call Gemini?            | **No.** `prepare()` reads one published school, counts published courses, calls `announceSchool()` (fixed EN/AR sentences).                      | `src/server/services/marketing.service.ts`                   |
| What starts it?                 | A signed-in administrator: `POST /api/v1/admin/marketing` with `{ "mode": "prepare", schoolId, channel }`. Not the cron.                         | `src/app/api/v1/admin/marketing/route.ts`                    |
| What does the cron do for it?   | `marketing.review-drafts` (scheduled every 6 hours): finds drafts waiting too long and raises a finding. It "approves, edits and posts nothing". | `src/server/jobs/handlers.ts`, `src/server/jobs/registry.ts` |
| Draft states                    | `draft` → `approved` → `published`, or `rejected`. `published` means a **person marked it posted**. No code sends or posts.                      | `src/server/domain/marketing.ts`                             |
| Copy rules                      | Keyword rules block guarantees, visa promises, invented social proof, superlatives, pressure. A draft that breaks one **cannot be approved**.    | `src/server/domain/marketing.ts`, `marketing.service.ts`     |
| Is `email.send_marketing` real? | Only a name in the planned-agent list (`permittedTools`). I found no sender in the code I read.                                                  | `src/server/domain/ai-agents.ts`                             |
| Who uses Gemini today?          | The **Sales Advisor** (`maxOutputTokens: 900`) and the "check integration" ping (`maxOutputTokens: 8`).                                          | `sales-advisor.service.ts`, `ai-integration.service.ts`      |

So "drafts only, human approval before anything leaves" is already how the code works. The pilot is mostly
**switching on, watching, and being able to stop**.

## 2. The pilot, step by step

**Stage 1 (recommended first): no model.** Preview only.

1. In Vercel, **Preview only**, add `AI_AGENTS_ENABLED` = `true` (exactly lowercase `true`; `TRUE`, `1`, `yes`, blank
   all mean off, and never throw. `src/lib/env.ts`, VERIFIED). Do not add it to Production.
2. **Before the redeploy**, deal with the Advisor. Agent rows are created the first time the registry runs
   (`ensurePlanned`, called from the overview and from `beginTask`, VERIFIED by reading). So: open `/admin/agents`
   once, find **Sales Advisor**, press **Disable**, confirm it shows disabled. Only then set the variable and
   redeploy. (Control = `POST /api/v1/admin/agents/sales-advisor/control` `{ "action": "disable" }`.) If the row is
   not there yet, disable it right after the redeploy and **leave Gemini unset**, which keeps the Advisor on plain
   wording and costs nothing.
3. Redeploy Preview (Vercel applies new variables only to new deployments, REPORTED by Vercel docs).
4. Sign in as an administrator, open `/admin/marketing`, prepare one draft for one school. Check it appears in
   `/admin/agents` recent activity and in `/admin/agents/history`.
5. Approve or reject it by hand. Mark it posted only if you really posted it yourself.

**Stage 2 (only if you want a model in the pilot): Gemini reword.** Needs code task P1 first, because no model touches
Marketing today.

- Create a Gemini key in Google AI Studio (free tier). Free-tier rate limits and whether free-tier prompts may be used
  by Google to improve products: **UNVERIFIED here. Read Google's current terms before sending any real student
  data.** The Marketing prompt would carry only catalogue facts (school name, city, course count), no personal data.
- Set `GEMINI_API_KEY` (Sensitive) and `GEMINI_MODEL` in Vercel, Preview only. There is **no default model**; you must
  choose one deliberately (`env.ts`). The model name is an owner decision (see the end).
- Set `GEMINI_DAILY_TOKEN_LIMIT` (see section 3).

## 3. Daily token limit: what to set, and why

- Built-in default if unset: **50,000 tokens per UTC day** (`DEFAULT_DAILY_TOKEN_LIMIT`). Valid range for the
  variable: whole number 1,000 to 1,000,000,000. Anything else is ignored and the default applies. VERIFIED.
- How the gateway counts: each call **holds** its worst case before it runs: `ceil((system + prompt characters) / 3)`
  input tokens plus the `maxOutputTokens` it asked for. It settles to the real figures after. A failed call keeps its
  hold. VERIFIED (`src/server/ai/gateway.ts`).
- Real per-draft use today: **0 tokens**, because there is no model call. VERIFIED.
- No measured Gemini figure for a Marketing draft exists in the code or tests. The test numbers (`400/600`,
  `1200/340`, `11/5`) are made-up fixtures, not measurements. **UNVERIFIED.** Do not quote them as real usage.
- **Estimate, not a measurement:** a reworded draft would send about 900 characters (instructions plus facts) and ask
  for at most 400 output tokens. Hold = 900 / 3 + 400 = **about 700 tokens**. Ten drafts a day is about 7,000.
- **Proposal: `GEMINI_DAILY_TOKEN_LIMIT=10000`.** That is about 14 drafts at the estimated worst case, well under the
  50,000 default, and it is a hard stop: when reached, calls are refused for the rest of the UTC day and agents use
  plain wording. Raise it only after `/admin/runtime` "Model use today (UTC)" shows real figures for a week.
- The Advisor would crowd Marketing out: one Advisor call holds its 900 output tokens plus its facts JSON divided by
  three (size of that JSON is UNVERIFIED). That is another reason to keep the Advisor **disabled** during the pilot.
- Set `GEMINI_INPUT_USD_PER_MTOK` / `GEMINI_OUTPUT_USD_PER_MTOK` only from Google's current price page. Free tier may
  show 0. Without them cost shows as "not estimated". VERIFIED.

## 4. Drafts only, human approval, nothing leaves (VERIFIED)

- Every `prepare` creates a `draft` row with `origin: "agent"`. Nothing is queued to send.
- `approve`, `reject`, `publish` are guarded single-row updates by an administrator (`marketing.service.ts` `act()`),
  state machine in `domain/marketing.ts`. A copy-rule violation blocks approval.
- The planned-agent list has `approvalActions: ["content.publish"]` and a generic approvals queue
  (`/api/v1/admin/agent-approvals`). Marketing's own page does the approval today.
- There is **no email, social or ad integration** wired for Marketing. I found none by search; I did not read every
  file.
- Pilot rule: **the pilot never adds a sender.** Any "send" is a separate decision with its own review.

## 5. Vercel cron, once a day (`17 3 * * *`): what exists, what is missing

| Item                                                            | Status today                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vercel.json` cron `/api/v1/internal/worker/tick`, `17 3 * * *` | **Exists.** VERIFIED in `vercel.json`.                                                                                                                                                                                                                                                                               |
| Route checks a secret                                           | **Exists.** `CRON_SECRET` via `workerSecret()`, 32+ chars. No secret: **503**, does nothing. Wrong or missing `Authorization: Bearer`: **401**, constant-time compare. VERIFIED (`src/app/api/v1/internal/worker/tick/route.ts`, `src/lib/env.ts`).                                                                  |
| Vercel sends the Bearer token itself                            | REPORTED (Vercel docs, and the route's own comment). Not seen working on this project. UNVERIFIED.                                                                                                                                                                                                                   |
| Runs on Preview                                                 | **Probably not.** REPORTED: Vercel runs crons on Production deployments only (the repo's own docs already mark this UNVERIFIED). On Preview, use **Run now** in `/admin/runtime` (button exists, `RuntimeActions.tsx`).                                                                                              |
| Hobby plan allows this schedule                                 | REPORTED: Hobby allows daily crons only, which is why it is once a day. Hobby is non-commercial (`MVP_READINESS.md`, REPORTED). Check Vercel terms before a commercial launch.                                                                                                                                       |
| A second scheduler                                              | **Exists in the repo:** `.github/workflows/agent-worker.yml` calls the same route (its comment says every 5 minutes) **only if** GitHub secrets `WORKER_TICK_URL` and `CRON_SECRET` are set; otherwise it skips with a notice. Whether they are set: UNVERIFIED. If set, the worker runs far more than "once a day". |
| What a tick does for this pilot                                 | Runs due schedules, including `marketing.review-drafts`. It cannot create or send a draft.                                                                                                                                                                                                                           |
| Cron needed at all for the pilot                                | **No.** `prepare` is manual. The cron adds only the "drafts waiting" nag and health jobs. With `CRON_SECRET` unset the route answers 503, which is safe.                                                                                                                                                             |

## 6. "What did the agent do today": what exists, what is missing

Exists (VERIFIED by reading the pages and routes):

- `/admin/agents`: every agent, status, approvals waiting, integration health, **recent activity**.
- `/admin/agents/history`: searchable execution history (agent, status, event type, date range, text).
- `/admin/agents/executions/[id]` and `/admin/agents/[key]`: one run in detail; per-agent page with the controls.
- `/admin/marketing`: the drafts, with approve / reject / posted buttons.
- `/admin/runtime`: worker last tick, jobs, **Model use today (UTC)**: calls, failed, tokens in/out, cost if prices
  set, the daily limit and whether it is the built-in default.
- API only: `GET /api/v1/admin/agent-events` (feed; filters `agent`, `eventType`, `from`, `to`, `page`, `pageSize`)
  and `GET /api/v1/admin/agent-executions`. **I found no page that uses the `agent-events` feed** (grep of
  `src/app` and `src/components` found no caller), so only an API client sees it as a feed.

Gaps:

1. **No daily digest.** Nothing summarises "yesterday: N drafts prepared, N approved, N rejected, N failures, N tokens"
   or pushes it to you. You must open the pages. (Task P3.)
2. **No "today only" shortcut** on the history page; the date filters are set by hand. (Part of P3.)
3. Draft counts by status are on `/admin/marketing` but not on `/admin/agents`. (Part of P3.)
4. On Preview the worker heartbeat will look "never run" if Vercel does not run the cron there. Not a bug.

Pilot routine until P3 exists: each morning open `/admin/agents` (recent activity) and `/admin/runtime` (model use).

## 7. The off switch: what it is, what flipping it takes

All VERIFIED in code, none run.

| Layer                    | How                                                                                                                                  | Redeploy? | What it stops                                                                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A. Pause one agent**   | `/admin/agents/marketing`: Pause. Same as `POST /api/v1/admin/agents/marketing/control` `{ "action": "pause" }`. `resume` undoes it. | **No**    | New tasks: `prepare` fails with "not available". Work already running finishes; the reply says `pause_requested` until it does. Honest, not an instant kill.                   |
| **B. Disable one agent** | Same control, `{ "action": "disable" }`. `enable` undoes it.                                                                         | **No**    | Refuses new work; reply says `disabled_work_in_flight` if something was mid-run.                                                                                               |
| **C. Pause the worker**  | `/admin/runtime`: Pause worker (global).                                                                                             | **No**    | Scheduled background jobs. Does **not** stop a manual `prepare`.                                                                                                               |
| **D. Kill all agents**   | Vercel: remove `AI_AGENTS_ENABLED` (or set anything but `true`), then **redeploy**.                                                  | **Yes**   | All in-process agents refuse to start work and are not marked connected; `beginTask` returns "disabled" before writing anything. Env changes need a new deployment (REPORTED). |
| **E. Cut the key**       | Delete `GEMINI_API_KEY` in Vercel and redeploy.                                                                                      | **Yes**   | All model calls; agents fall back to plain wording. Marketing is unaffected (it never used the key).                                                                           |

There is **no single in-app "pause everything" button**. Layer A is the one-click for Marketing. Layer D is the
"stop everything" and costs a redeploy. A single in-app button is task P4.

## 8. Key handling

- The Gemini key lives **only** in Vercel environment variables, marked **Sensitive**, Preview only for the pilot.
  Never in the repo (`.env.example` holds placeholders only), chat, tickets or logs. `GEMINI_API_KEY` is read only in
  `src/lib/env.ts`, is never sent to the client, and the gateway "never logs prompts or replies". VERIFIED by reading;
  I did not search every log statement.
- **A Gemini key was pasted in chat earlier. Treat it as leaked.** Revoke it in Google AI Studio **before** creating a
  new one, even if it was never used. I cannot see or test that key and did not look for it.
- New key: create it fresh and paste it straight into Vercel, never into chat. Rotate if it ever appears in a log,
  screenshot or message. `CRON_SECRET` likewise: 32+ random characters, Vercel only (and the GitHub secret if that
  scheduler is used).
- A free-tier key has quotas, not a bill. Keep the daily token limit anyway.

## 9. Go / no-go checklist

**Go only if every line is YES.**

- [ ] The Gemini key pasted in chat earlier is **revoked** (Stage 2 only; Stage 1 needs no key).
- [ ] The setting is on **Preview only**. Production has no `AI_AGENTS_ENABLED`.
- [ ] Sales Advisor shows **disabled** in `/admin/agents` (or Gemini is unset, so it is plain wording).
- [ ] `GEMINI_DAILY_TOKEN_LIMIT=10000` set (Stage 2).
- [ ] You can sign in to `/admin` with the second step, and you pressed **Pause** and **Resume** on Marketing once and
      saw it take effect.
- [ ] One test draft prepared, visible in `/admin/agents` activity, rejected or approved by hand, nothing posted.
- [ ] You know whether the GitHub Actions scheduler secrets are set (decides how often the worker runs).
- [ ] The person on call has read the rollback below.

**No-go** if any of: the Advisor cannot be disabled; Production would be touched; the old key is not revoked
(Stage 2); the model name is not chosen (Stage 2); #42 is not settled.

## 10. Rollback

1. **Pause** the Marketing agent (layer A). Seconds. Confirm the page says paused.
2. Remove `AI_AGENTS_ENABLED` (Preview), redeploy. Everything refuses to start work.
3. Remove `GEMINI_API_KEY`, redeploy, and revoke the key in Google AI Studio.
4. Leave existing drafts alone. They are rows; nothing was sent. Reject any you do not want.
5. Nothing to roll back in the database: the pilot adds drafts and events only, no schema change.

## 11. Code changes needed (small tasks for a later builder session)

Start only after #42 is settled and merged. None is a migration.

| #   | Task                                                                                                                                                                                                                                                                                                                                | Files                                                                                                                                                                       | Size |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| P0  | **Nothing is needed for Stage 1.** Confirm by running it on Preview.                                                                                                                                                                                                                                                                | none                                                                                                                                                                        | S    |
| P1  | Optional model reword for Marketing: send only catalogue facts through `modelGateway().asProvider({ agentKey: "marketing", purpose: "marketing.reword" })`, `maxOutputTokens: 400`; fall back to `announceSchool()` on any failure; run the copy-rule check on the result; never auto-approve; record a `model.generate` tool call. | `src/server/services/marketing.service.ts`, `src/server/domain/marketing.ts`, `tests/integration/marketing.test.ts`, new unit test                                          | M    |
| P2  | Admin form checkbox "reword with the model", off by default (EN and AR copy).                                                                                                                                                                                                                                                       | `src/components/admin/marketing/MarketingForms.tsx`, `marketing-copy.ts`                                                                                                    | S    |
| P3  | Daily summary: a service method counting executions by status, drafts by status, failures and tokens for a UTC day; a card at the top of `/admin/agents`; route `GET /api/v1/admin/agent-daily-summary?day=`. No email in this task.                                                                                                | `src/server/services/agent-runtime-overview.service.ts` (or new service), new route under `src/app/api/v1/admin/`, `src/app/admin/agents/page.tsx`, `agents-copy.ts`, tests | M    |
| P4  | "Pause all agents": one action looping over `registry.control`, plus a button on `/admin/agents`. Optional.                                                                                                                                                                                                                         | `src/server/services/ai-agent-registry.service.ts`, new route, `src/components/admin/agents/agent-controls.tsx`                                                             | M    |
| P5  | Show on `/admin/runtime` whether `CRON_SECRET` is set (never the value) and the last tick, so "cron not configured" is visible. Check what is already shown first.                                                                                                                                                                  | `src/app/admin/runtime/page.tsx`, `runtime-copy.ts`                                                                                                                         | S    |
| P6  | Doc fix: one line in the Control Room docs that Marketing needs no model.                                                                                                                                                                                                                                                           | `docs/CONTROL_ROOM_ACCESS.md`, `docs/CONTROL_ROOM_WALKTHROUGH.md`                                                                                                           | S    |

Tests required before P1 merges: unit (gateway refuses over budget; a failed reword falls back to the template; a
reworded text that breaks a copy rule cannot be approved); integration (a paused agent refuses `prepare`; a draft stays
`draft` until an administrator acts).

## Owner decisions needed

1. Stage 1 first (no model, no key), or straight to Stage 2 with Gemini? **Recommendation: Stage 1 first.**
2. If Stage 2: which Gemini model name goes in `GEMINI_MODEL`? (No default exists.)
3. Is `GEMINI_DAILY_TOKEN_LIMIT=10000` the number you want?
4. Confirm the Sales Advisor stays **disabled** during the pilot.
5. GitHub Actions scheduler on (frequent ticks), or only the daily Vercel cron?
6. Preview only, or also a later Production pilot? (Needs your words and its own checklist; not covered here.)
7. Who may approve drafts, and who posts them?

## Not verified

- That the Gemini key pasted in chat is revoked, or that no other copy exists. I did not look for it.
- Real Gemini token use per draft. No measurement exists in the repo; the 700-token figure is my estimate.
- Google free-tier limits and data-use terms. Not read.
- That Vercel Cron works on this project, runs on Preview, or accepts this schedule. Documentation claims only.
- Whether the GitHub secrets `WORKER_TICK_URL` / `CRON_SECRET` are set, or whether `CRON_SECRET` is set in any Vercel
  environment.
- That `/admin/agents` really creates the agent rows before first use, and so whether the Advisor can be disabled
  before its first use. I read the code path; I did not run it.
- That the running site shows the pages and buttons described. I ran no server, no test, and touched no database.
- #42's content. It is a draft; I did not check whether it changes any file named here.
