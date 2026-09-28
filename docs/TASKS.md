# Tasks

**Updated:** 2026-09-28 by Claude Code.

What is done is summarised in `docs/PROJECT_STATE.md`; this file is what is
**left**, in the order it should be done. Each item says why it is where it
is. The detailed record of who built what is `docs/AI_HANDOFF.md`, and the
reasoning behind each architectural choice is in `docs/DECISIONS.md`.

---

## Needs the human developer

Only a person can do these, and several block launch.

- [ ] **Merge the working branch.** `claude/quirky-wozniak-9a5b76` carries
      the homepage redesign, Arabic, compare, messaging and the bug sweep.
      Open a pull request from it to `main` on GitHub and merge once CI is
      green.
- [ ] **Give Vercel a database.** Set `DATABASE_URL` (Postgres 15+) in the
      Vercel project, then run `pnpm db:migrate` and `pnpm db:seed` against
      it once. Without it the deployed site cannot read the catalogue.
- [ ] **Saudi-qualified legal review** of the data-residency posture
      (D-0012 is an engineering assessment, not legal advice), including the
      rules for minors.
- [ ] **Choose a transactional email provider.** Needed for notifications,
      password reset and email verification. It processes personal data, so
      it falls under the same transfer analysis.
- [ ] **Write the visual direction** (`bridge-design` skill, section 7). The
      teal palette is still a placeholder.
- [ ] **Real school content**: photographs with permission, verified
      listings. Everything in the seed is labelled development data.

---

## Next, in order

0. **Verify school claims before any real family uses messaging.** A
   self-claimed school account can write to applicants under the school's
   name (D-0018, D-0020). The payment-safety warning is a stopgap. Minimum:
   an admin approves each claim, or the claim is confirmed by email to an
   address on the school's own domain.
1. **Notifications (email).** Messages and status changes are only seen
   when someone opens the application. This is the biggest gap in the loop
   a family actually experiences. Needs the email provider above.
2. **Guardianship request and verification.** Tables and access rules exist
   and are tested; nothing creates a link. Once it exists, a parent can name
   a linked child when applying (`ApplicationService.create` then takes the
   child's id; the comment there says where).
3. **Agent applications on a student's behalf.** Depends on 2: the same
   linking pattern, from agent to student. Until then agents can only save
   and compare, and the UI says so.
4. **Shared rate limiting.** The sign-in limiter is in memory, per process;
   on serverless hosting each instance counts separately. Move it to
   Postgres or a KV store, then extend it to registration and messaging.
5. **Bearer tokens for the mobile app.** The API is cookie-only.
   `src/server/auth/request.ts` is the one place to add an `Authorization`
   header read.
6. **Arabic for the remaining pages**: the two dashboards and the
   application page (including the journey timeline and flight demo). The pattern is `home-copy.ts` (typed
   `Record<Locale, …>`); remove each page's `lang="en" dir="ltr"` as it is
   translated.
7. **Mark-as-read for messages**, and unread counts on both dashboards.
   `conversation_participants.last_read_at` is written on send only.
8. **Document upload** (passport, offer letter). Needs a storage provider
   decision (D-0007) and the access log that already exists in the schema.
9. **Promotion code redemption.** Schema exists; no logic.
10. **Admin moderation**: listings, school claims (D-0018 is unverified by
    design for the pilot), accounts.
11. **School self-service**: editing their own courses and prices.
12. **The school picker at registration lists only the first 50 schools**
    (the search page-size cap). Past 50 listings a school cannot be
    claimed. Replace it with a search-as-you-type field backed by
    `GET /api/v1/schools?name=`.

---

## Security hardening, before real users

- [ ] Content-Security-Policy with a per-request nonce (baseline headers are
      in `next.config.ts`; CSP is not)
- [ ] HSTS at the edge
- [ ] Row-level security (D-0008), or a documented decision not to
- [ ] Least-privilege database role for the application
- [ ] Structured logging with a redaction policy
- [ ] Privacy notice, consent capture, retention schedule
- [ ] Data export and erasure (PDPL)
- [ ] A security test pass: privilege escalation and direct object
      references across every `/api/v1` route

## Platform

- [ ] Staging environment
- [ ] Backups with a tested restore
- [ ] Error tracking and uptime monitoring

---

## Explicitly out of scope for v1

Real airline APIs · government visa integrations · payment infrastructure ·
large-scale messaging infrastructure · recommendation AI · advanced
analytics · native mobile apps.

Use realistic simulated data where an external system does not exist yet,
and label it as simulated where a user can see it (the flight stage does).
