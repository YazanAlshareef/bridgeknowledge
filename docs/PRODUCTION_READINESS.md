# Production readiness for the AI features

**Updated:** 2026-10-10. Written from the code and docs, not from the live
deployment: nothing here was checked against Vercel, Neon or Google. Mark an
item done only after you have seen it work.

## Status

| Area                                | Status                                                                                         | Notes                                                                                  |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Production database                 | **Not confirmed.** `docs/TASKS.md` lists "give Vercel a database" as open                      | Migrations 0009 to 0011 run on deploy (D-0025). Run them on a Neon branch first.       |
| Environment variables               | `DATABASE_URL` required. `GEMINI_API_KEY` and `GEMINI_MODEL` optional and **not set anywhere** | Without Gemini the Sales Advisor uses plain wording. Support never uses a model.       |
| Gemini                              | **Never called.** Host not reachable from the build sandbox                                    | Provider is tested only against a fake. "Run a check" on `/admin/agents` is the proof. |
| Email provider                      | **Not chosen.** Nothing sends email                                                            | No agent has an email tool.                                                            |
| College channels, Almatar, payments | **Not built**                                                                                  | Shown as "Not built" in integration health.                                            |
| Monitoring and error reporting      | **None configured**                                                                            | Control Room shows agent runs only. Add error reporting before launch.                 |
| Backups                             | **Unverified.** Neon offers restore; nobody has tested one                                     | Test a restore before real users.                                                      |
| Privacy notice and consent          | **Not built** (`docs/SECURITY.md`)                                                             | Support cases store a person's words. Needs a notice and a retention rule.             |
| Seed data                           | **Illustrative.** 20 invented schools (D-0025)                                                 | Replace before launch. The advisor recommends whatever is published.                   |
| Knowledge base                      | **Empty**                                                                                      | Staff must write and verify public articles.                                           |
| Retention and deletion              | **Not built** for support cases and agent events                                               | Event log is append-only; purge needs a documented procedure.                          |
| Legal review                        | **Not done**                                                                                   | See below.                                                                             |

## Needs a qualified lawyer (not an engineering call)

- Saudi PDPL and the other target markets: lawful basis and consent for AI
  processing, support-case storage, follow-up messages.
- Minors and guardians.
- Sending personal data to a model provider abroad (Gemini), if enabled.
- The wording "not a government authority" and any visa guidance.
- Retention and deletion periods; a person's right to export and delete.

## Steps for you (beginner)

### A. Connect Gemini (optional, free tier may apply; check Google's pricing yourself)

1. Open https://aistudio.google.com/apikey and sign in with your Google account.
2. Click **Create API key**. Copy it. **This is a secret: never paste it in chat, a file in Git, or a screenshot.**
3. Choose a model name from Google's current list at https://ai.google.dev/gemini-api/docs/models. Pick one yourself; the code has no default.
4. Local: create the file `.env.local` in the project folder (it is ignored by Git) and add two lines: `GEMINI_API_KEY="..."` and `GEMINI_MODEL="..."`. Save.
5. Production: in Vercel open your project, then **Settings**, then **Environment Variables**. Add `GEMINI_API_KEY` and `GEMINI_MODEL` for Production. Mark the key **Sensitive**. Redeploy.
6. Check: sign in as an admin, open `/admin/agents`, find **Google Gemini** under Integration health, press **Run a check**.
7. Success: the row says **Verified** and "The model answered (...)". If it says **Failing** with `rejected`, the key or model name is wrong; `rate_limited` means wait; `unavailable` means Google could not be reached. If it says **Not configured**, a variable is missing or you have not redeployed.

### B. Give the site a production database (needed for everything)

1. In Vercel open the project, then **Storage**, then create a **Neon** database and connect it to the project for Production (see `docs/TASKS.md`).
2. Redeploy. The build applies migrations 0009 to 0011.
3. Check: open `/api/v1/health`; then `/admin/agents` as an admin.

### C. Make an administrator

Administrators sign in at `/admin/login` with a password and an authenticator app (D-0052). Before anyone can, set `ADMIN_2FA_KEY` in Vercel (32 random bytes, base64; see `.env.example`). Without it administrator sign-in refuses on purpose.

The first administrator, no database command: register that account on the site, set `ADMIN_BOOTSTRAP_TOKEN` (32 or more random characters) in Vercel, redeploy, open `/admin/bootstrap`, enter the account's email and password and the token, set up the authenticator, save the ten recovery codes, then sign in at `/admin/login` (wait for the app to show a new code first). Delete `ADMIN_BOOTSTRAP_TOKEN` afterwards. (Or run `pnpm admin:promote you@example.com` against the production database URL from your own computer: it prints a one-time enrolment code, once. Open `/admin/login`, enter the password, then that code, then set up the authenticator. Keep the connection string secret.)

Make a second administrator the same way. If one loses both the authenticator and the codes, `pnpm admin:reset-2fa <email>` clears them and prints a new one-time enrolment code (database access; do this on production only with the owner's explicit approval). With a second administrator you will rarely need it.

### D. Write the first support articles

Open `/admin/knowledge`, press **New article**, fill the fields, set **Public**, save, then press **Verify**. Only verified public articles are ever shown to customers.

## Before real users

Seed data replaced; at least ten verified articles; monitoring; a tested backup restore; privacy notice and consent; retention rules; a person watching `/admin/support` daily; legal review done.
