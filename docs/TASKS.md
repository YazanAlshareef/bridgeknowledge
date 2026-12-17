# Tasks

**Updated:** 2026-11-10 (owner list at the top, after the catalogue load); 2026-10-19 by Claude Code (Arabic style guide, glossary and checks, D-0056; cursors, selection and states, D-0055); 2026-10-17 (administrator sign-in, D-0052); the rest 2026-10-07 (W10).

> **Status note, 2026-12-14.** Work since 6 Dec is in `docs/IMPROVEMENT_LOG.md` ("Cycle 2026-12-14") and
> `docs/DECISIONS.md` D-0071 to D-0081. The ranked list of what is next is the backlog at the end of that cycle entry;
> the sections below are older and may list done items. Model and merge rules: D-0081, relaxed by D-0082 (no review
> gate). Owner-only items are unchanged.
>
> **Update, 2026-12-17.** Done since: compare wording (PR 109), flaky card-number test (PR 110), local public and
> signed-in audits (PR 112, 113), ended applications refuse journey records (PR 114), `/account` redirect (PR 115).
> **Open from the audits, need a product call or data:** visa, flight and arrival actions before an offer is accepted;
> Arabic school names (the catalogue has no Arabic name field); signed-out `/visa` and `/support` render without a
> redirect (confirm intended); no in-app dark-mode toggle. A `loading.tsx` is deliberately absent (ARCHITECTURE.md).
> **CI note:** Docker Hub rate limits (429) on the `postgres:16-alpine` pull have failed the integration and e2e jobs;
> fix (PR 117, 2026-12-17) pulls the image from Amazon's public mirror (`public.ecr.aws/docker/library/postgres:16-alpine`);
> CI passed on it. If 429s return, a Docker Hub login (secrets) is the fallback.

What is done is summarised in `docs/PROJECT_STATE.md`; this file is what is
**left**, in the order it should be done. Each item says why it is where it
is. The detailed record of who built what is `docs/AI_HANDOFF.md`, and the
reasoning behind each architectural choice is in `docs/DECISIONS.md`.

The redesign (W0 to W10, D-0030 to D-0035) is finished. The sections below
headed W0 to W9 are the record of what each wave deferred; **"W10: final QA"
(near the end of this file) is the current list to prioritise from**, with a
severity and a page on every item, and the one place that collects every
Arabic string still waiting for a native reader.

---

## Owner: what you still have to do (plain words, 10 Nov 2026)

**Already done** (REPORTED by the prompt writer): the real catalogue is loaded (49 schools after the third load), the 20 invented schools are
hidden (archived, not deleted), and the two Vercel variables for the load were removed. A **second load** ran on 2026-11-11
(REPORTED; fingerprint `ac7e1f4c...` at `main` `1f52aec`): Arabic summaries, seasonal estimates, intake notes and dates. A **third load** ran on 2026-11-16 (REPORTED by the prompt writer; fingerprint `f52c9d7f...06f52d7` at `main` `ec6a049`): 7 new schools, 49 published. Where things stand on one page:
`docs/MVP_READINESS.md`. Your links: `docs/LINKS.md`.

**Do these first (a few minutes each):**

- [ ] **Look at the live site.** Open it, search for schools, open three or four school pages, and check the prices and
      dates look right. Tell the session anything that looks wrong. Do not paste a password or a code into the chat.
- [ ] **Look at the Arabic pages too** (switch the language): the 49 summaries are machine-drafted, so read a few.
      Courses marked "(estimate)" are seasonal prices; the school confirms them.
- [ ] **Then delete the Neon backup branch `before-catalogue-1106`**, but only once you are happy with the live site. It is
      a full copy of the live database, personal data included, so it should not sit there. (Once it is gone, the way back
      is archiving the new schools; the runbook, section 6, explains.)
- [x] **The access gate is on** (VERIFIED 2026-11-10: the live address answers 401 "This site is private"). Keep the
      code safe, and do not switch the gate off until every row of part B of `docs/MVP_READINESS.md` is done.
- [ ] **Check an administrator can sign in** (`docs/CONTROL_ROOM_WALKTHROUGH.md`). Nobody is known to have done this on the
      live database with a real authenticator app.

**Needs a person, not code:**

- [ ] **A native Arabic reader** goes through the pages and the new wording (see "Needs the human developer" below).
- [ ] **Native Arabic read of the 49 summaries** (list in `docs/catalogue/ARABIC_REVIEW.md`). They are machine-drafted from our own
      English summaries, with the school and city names kept in English; mark each line `OK` or write the corrected Arabic.
- [ ] **A lawyer** reads the privacy notice and the terms. The company (legal entity) has to exist. Contracts with schools
      are needed before showing prices or taking applications on their behalf. Use no school photo until the
      school agrees in writing.
- [ ] **Price-list emails to the schools that are waiting.** The list is `docs/catalogue/NEXT_BATCH.md`; the templates are
      `data/catalogue/REQUEST_PRICE_LISTS.md`. **Nothing is sent until you approve the wording.**
- [ ] **21 courses still have no start dates and no note** (VERIFIED in the data file): ask the schools, or accept that the
      page says "Start dates are not listed here. See the school's own page for dates."
- [ ] **From 1 January 2027:** ask the session to read again the prices that were stored from a 2026 list
      (`docs/catalogue/NEXT_BATCH.md`, section D). Then a new load: `docs/catalogue/LOAD_RUNBOOK.md`, "The next load,
      short path". A new load re-applies the whole file, so tell the session about any change you made by hand first.

**Before the public launch (not now; none of it is code):**

- [ ] A domain; a paid Vercel plan (the project is on Hobby, REPORTED); an email provider; error and uptime monitoring; a
      tested backup restore; the database passwords changed just before real families arrive.
- [ ] Gemini: a paid tier with a spending cap, then a pilot with one agent and no real student text. Agents stay off
      until then.
- [ ] Search engines stay shut out (`SITE_INDEXING` unset) and the gate stays on until every row of part B of
      `docs/MVP_READINESS.md` is done. There are no payments in the product, on purpose.

**Please do not:** put the two load variables (`CATALOGUE_LOAD_APPROVAL`, `CATALOGUE_LOAD_SHA256`) back in Vercel unless
you want another load; add any database password to GitHub; or paste a password, a code or a connection string into a
chat.

---

## Agents off by default and the model cap (D-0059)

Built on `claude/fix-agents-off-and-cap`. Left:

- [ ] **Owner:** decide when to set `AI_AGENTS_ENABLED=true` in Production.
      Until then the advisor, support and the other in-process agents refuse
      requests and the scheduled agent jobs fail without retrying.
- [ ] **Owner:** confirm the 50,000 tokens a day default, or set
      `GEMINI_DAILY_TOKEN_LIMIT`, before enabling a Gemini key.
- [ ] Mark estimated token rows (needs a migration; not worth it yet).
- [ ] A per-agent token limit, and a scheduled-job filter so an off agent's
      schedules do not create failed jobs every slot.

## Cursors, selection and interaction states (D-0055) — left

Built on `claude/fe-wave1-states`; local, not CI.

- [ ] **Arabic native read** of the three new strings in
      `src/components/application/application-copy.ts`: "انسخ الرقم المرجعي ..." (the copy
      button's name), "تم نسخ الرقم المرجعي" (the toast) and "ما قدرنا ننسخه. حدّد الرقم
      المرجعي وانسخه بنفسك." (the failure toast). "الرقم المرجعي" is the term the support and
      admissions screens already use.
- [ ] **Browsers and devices not tried:** Safari and Firefox (`::selection` inheritance,
      `:autofill`, `:has()` in the cursor rule), a real phone (tap highlight, 36px/44px copy
      button), a real screen reader on the application card (its name is now built by
      `aria-labelledby`, not by being one link), and real browser autofill.
- [ ] **Application card focus ring:** the card is no longer one link, so a keyboard user's ring
      is round the title only (the same as a school card), not the whole card as before.
      A card-level ring (`has-[a:focus-visible]`) would restore it; not done, owner's call.
- [ ] **Accepted by the reviewer, owner may revisit (D-0055):** a card-wide focus ring; the
      text caret over raised text hides the "card opens" cue there; the reference is read
      twice by a screen reader on the application card.
- [ ] **A copy button on the application page's header** (the reference is there as plain,
      selectable text). Not asked for; not built.
- [ ] **`cursor` over ordinary text is `auto`**, not the literal `text`. The browser draws a
      caret over glyphs. Say so if a stylesheet audit asks for `text`.
- [x] **A `label[for]` whose input is disabled** now shows not-allowed for the Input,
      Textarea and Select shapes (a sibling `:has()`); a label for a field elsewhere in the
      page, not a sibling, would still show a pointer.

## Agent organisation control plane (D-0051)

Wave A (backend) is built on `claude/agent-org-control-plane`. Left, in order:

- [ ] **Wave B: the control room screens** (roster and chart, activity feed,
      task board, per-agent page, approvals, contact log, commits, blockers,
      usage, global pause). EN and AR, phone and desktop, polled.
- [ ] **Wave C: register the CEO and six department leads** with allowed and
      prohibited actions, map the eight existing agents under them, Engineering
      agents never merge or deploy. Not enabled until the owner enables them.
- [ ] **Wave D: demo data**, labelled and removable.
- [ ] **A GitHub read token** so a code change can be marked verified; until
      then every one is "reported by the agent".
- [ ] **Owner decisions:** Admissions under Sales or Operations; Pricing under
      Finance, Sales or R&D; what R&D owns first.
- [ ] **Arabic native read** of the seven `org.*` event labels in
      `agents-copy.ts` (e.g. "مسودة رسالة (لم تُرسل)").
- [ ] **Test migrations 0009 to 0022 on a Neon branch** before any merge to main.

## Org layer — known limits (review of 626d9b8)

Second review of a3abcfc (nothing calls these methods yet, so none is reachable):

- A task that ends `failed` or `done` does not withdraw contacts of its still-open
  descendants: an approved contact under a failed parent stays `approved` with a live
  approval, it can never be sent, and `requestContactApproval` and `draftContact` do
  not check ancestors, so a person can be asked to approve a message that cannot go.
- `recordSendFailure` locks contact then approval, while approval decide/cancel locks
  approval then contact: a rare deadlock is possible. Postgres aborts one transaction
  (40P01, fails closed), but the caller sees a 500 instead of a mapped `conflict`.
- `requestContactApproval` creates the approval before updating the contact; if the
  contact was withdrawn in between, a pending approval is left in the admin queue.
- The worker/`recordSend` ordering is an open design point (see D-0051).

Found by the independent authorisation review and left as they are. The five
holes it confirmed are fixed (D-0051, "Review fixes").

- [ ] **ENGINEERING_PROHIBITED is dead code; nothing is seeded.** No executive or
      department leads exist, and the eight existing agents are unplaced, so the
      chart is empty until Wave C.
- [ ] **Org-shape invariants are checked only on the row being updated.**
      Executive and lead uniqueness (one CEO, one lead per department) is not
      enforced, and changing a parent's tier or department does not re-check its
      children.
- [ ] **A lost race can leave an orphan pending approval** (an approval opened for
      a contact that then moved on), and the approvals screen can show a stale
      "approved" for a contact that was withdrawn.
- [ ] **A concurrent grandchild insert during a cancel cascade** can be missed by
      the recursive cancel, leaving an open task (and its unsent contacts) under
      a cancelled ancestor. Not cosmetic on its own, but it cannot send:
      `recordSend` refuses when any ancestor task has ended. Its contact stays
      `approved` until someone withdraws it.
- [ ] **Not redacted: a code change's `url` and `branch`, and a send's `provider`
      and `providerMessageId`.** The redactor would mask a real 40-character
      commit sha in a URL and parts of provider message ids, which could collide
      on the unique index. They are supplied by the trusted runtime, not by a
      model. Revisit with an allow-list (https GitHub URL pattern) instead.
- [ ] **A draft can still be written on a finished task** (`draftContact` does not
      check the task state). It can never be sent: `recordSend` refuses it.
- [ ] **`consume` reads the agent without a lock.** `recordSend` share-locks the
      agent row, so a pause that is mid-commit is waited for; `consume` called on
      its own has the old window.
- [ ] **Lock order differs between the send and the approval paths** (a send
      locks agent, tasks, contact, approval; deciding or cancelling an approval
      locks approval first). It fails closed: Postgres aborts one of the two
      transactions with a deadlock error, and nothing is sent or half-written.
      Left as it is.
- [ ] **The worker must `consume` the approval before it calls the provider.**
      `recordSend` records after delivery (D-0051, "Review fixes").

## Needs the human developer

Only a person can do these, and several block launch.

- [ ] **Native Saudi reader sign-off: nothing is approved Arabic until then.**
      Wave 3 wrote an Arabic style guide, a glossary and an inventory
      (`docs/ARABIC_STYLE.md`, `docs/ARABIC_GLOSSARY.md`,
      `docs/ARABIC_INVENTORY.md`, D-0056), all **proposed**: the author is not a
      native reader and no one who is has read any of it, or any Arabic string
      already in the product (BLK-013). The owner decides the voice (it moves
      away from D-0019's "Gulf register"); a native Saudi reader reads the
      guide, the glossary rows marked "needs native read" and the strings they
      replace; the owner's lawyer reads the legal, privacy, terms, cookies,
      visa, payment and complaint strings (Table C of the inventory). Until all
      of that, the string-level changes below are **proposed, not yet applied**,
      and the known-violation lists in `tests/unit/data/` stay as they are.

- [ ] **Lawyer decisions on Arabic against English** (`docs/ARABIC_LAWYER_REVIEW.md`).
      An independent reviewer found places where the Arabic legal and compliance text
      says something the English does not, and **none was changed**: the terms say
      prices are «تقريبية» (the English says "indicative"); the privacy notice says
      «مشفّرة» (encrypted) where the English says "salted one-way hash"; the terms say
      continued use «تعني قبولك» (means your acceptance) where the English says "the new
      terms apply"; the visa copy says «تم التحقق في» (verified) where the English says
      "Checked on" (the support copy says «تمت المراجعة»); the FAQ asks «هل الاعتمادات
      موثّقة؟»; the support compliance line says «نعتمد تأشيرات». Also the English side:
      the sales-advisor agent definition still says it "recommends", against the advisor
      page. Four spelling-only edits in legal and support texts are listed there with
      before and after, to accept or revert.
- [ ] **Wave 2: Arabic page titles and metadata** (listed in the same file, section 4):
      the `%s · Bridge Knowledge` title template, and the Arabic `metaTitle` and
      `metaDescription` strings that still carry region words.

- [ ] **Open the site to search engines only at launch.** Until then the site
      is private: `robots.txt` disallows everything and every response carries
      `X-Robots-Tag: noindex, nofollow`. At launch, once the owner and a
      lawyer have cleared the launch gate, set `SITE_INDEXING` to exactly `on`
      in Vercel (Production) and redeploy: the header is fixed when the site is built and
      robots.txt reads the switch on each request, so a redeploy keeps the two together.
      `noindex` keeps search engines out; it does not stop a person who has the
      address. A separate access gate is still to be built (see the plan).

- [ ] **Give Vercel a database.** Storage > create a Neon database >
      connect it to the project for Production, then redeploy. The build
      migrates and seeds it (D-0025). Delete any `DATABASE_URL` that still
      holds the `db.example.com` example.
- [ ] **Set `ADMIN_2FA_KEY` on Vercel (Preview, not Production; D-0052), then create the first
      administrator.** Make the key with
      `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
      and store it only in Vercel's environment settings. Without it nobody can
      sign in as an administrator. Then register a normal account on the site, set
      `ADMIN_BOOTSTRAP_TOKEN` (32+ random characters), redeploy, open
      `/admin/bootstrap`, finish the authenticator setup, save the recovery codes,
      and remove the token (exact formats, a Windows PowerShell generator and the
      Vercel steps: `docs/PRODUCTION_READINESS.md` C1; the token is single-use).
      Create a second administrator the same careful way
      (`pnpm admin:promote`, then its first `/admin/login`): it is what makes
      `pnpm admin:reset-2fa` (which needs your approval on production) rarely
      necessary. Keep the key: changing it makes every stored authenticator
      unreadable.
- [ ] **Replace the demo catalogue before launch.** Production is seeded
      with the invented development schools so the site can be viewed
      (D-0025). They must be gone before real visitors arrive.
- [ ] **Saudi-qualified legal review** of the data-residency posture
      (D-0012 is an engineering assessment, not legal advice), including the
      rules for minors.
- [ ] **Choose a transactional email provider.** Needed for notifications,
      password reset and email verification. It processes personal data, so
      it falls under the same transfer analysis. Code is built for Resend
      (D-0073); still to do: confirm Resend's terms and region, verify a
      sending domain, set `RESEND_API_KEY` and `EMAIL_FROM` in Production,
      and name the provider in the privacy notice.
- [ ] **Business details for the legal pages** (skipped on request, 2026-10-10,
      to be done later): the legal or trading name, registered address, a
      contact email, and the governing law. The privacy notice, terms and
      cookie notice (`/privacy`, `/terms`, `/cookies`) are written without them
      and are incomplete until they are added to
      `src/components/legal/legal-copy.ts`. **Launch blocker.**
- [ ] **A legal read of the privacy notice and terms.** They were drafted from
      what the code does, in plain language. They are not legal advice. Also
      decide how long each kind of record is kept (there is no retention
      schedule yet) and what an administrator may erase when a school already
      holds an application.
- [ ] **Apply the least-privilege database role to production**
      (`scripts/sql/app-role.sql`, steps in `docs/DATABASE.md`), then point
      `DATABASE_URL` at it and keep the owner in `DATABASE_URL_UNPOOLED`.
- [ ] **Answer privacy requests.** Until a fulfilment tool exists, an
      administrator reads `GET /api/v1/admin/data-requests`, does the work by
      hand, and answers with `POST /api/v1/admin/data-requests/<id>`.
- [x] **Write the visual direction** (`bridge-design` skill, section 7).
      Done: "Ink & Paper", D-0030 (2026-09-30).
- [ ] **Real school content**: photographs with permission, verified
      listings. Everything in the seed is labelled development data.

---

## AI agents (D-0036)

- [x] Registry, executions, events, approvals, redaction, Control Room (EN/AR).
- [ ] Machine authentication, then an ingestion route, before any agent runs in
      another process.
- [x] Model-provider abstraction (Gemini unverified, mock, unavailable),
      integration health with stored checks (D-0037).
- [x] Sales Advisor v1 on the catalogue: `/advisor`, no sending, no booking.
- [x] Knowledge base, support cases, Customer Support v1 (website text), staff
      pages, hand-off button (also on the advisor): D-0038.
- [ ] **Staff must write and verify the first public articles** (`/admin/knowledge`).
      None exist; support answers nothing from articles until they do.
- [ ] Staff notification when a support case arrives (none today); retention and
      deletion rules for cases and agent events; legal review of consent wording.
- [ ] Native Arabic read of `src/components/support/support-copy.ts` and
      `src/components/admin/support/admin-support-copy.ts` (`ar`).
- [ ] Native Arabic read of the page-title strings: the brand and description in `src/lib/site-metadata.ts` and
      `metaTitle` in `src/components/home/home-copy.ts` (`ar`).
- [ ] **Known gaps from the independent review (2026-10-10), not fixed:**
      account deletion will hit CHECKs that require a named decider
      (`ai_agent_approvals`, `knowledge_articles`) while their foreign keys say
      `SET NULL` (decide how to pseudonymise before building deletion); the
      event-log purge switch is a session setting any database role can use
      (move purge behind a SECURITY DEFINER function and run the app as a role
      without DELETE); IPv6 rate-limit keys are per address, not per /64;
      a definition-version bump replaces an administrator's tool and approval
      lists; `GET /api/v1/admin/agents` upserts the planned rows;
      `readJsonBody` ignores Content-Type (CSRF rests on SameSite=Lax).
- [ ] **Launch-readiness gaps from the review of the reconciled branch (2026-10-11), not fixed:**
      agent event and execution rows grow without a purge job; `scripts/sql/app-role.sql`
      now revokes UPDATE/DELETE on the agent, complaint, admissions, knowledge-version and
      integration-check histories (fixed after this review), but still leaves DELETE open on
      `ai_agent_approvals`, `ai_agent_executions` and `data_requests`, and the purge switch
      (`bk.allow_event_purge`) works for any session: replace it with a role check;
      `clientIp()` now keys one client to one canonical address (fixed after this review); the privacy and
      terms pages promise deletion and anonymisation that no code performs (data
      requests are only recorded) and predate the agents and any model provider;
      `/auth/register` has no endpoint-wide cap (only per-address); client-address trust
      assumes Vercel's forwarded headers; the `src/proxy.ts` WebView comment overpromises;
      `/complaints` is not in the sitemap and is `noindex`; the in-place language switch
      can lose the choice if the visitor navigates away mid-request.
- [ ] Production database: run migrations 0009 to 0016 on a Neon branch first. A database
      that applied the old security-branch `0009` (terms and data requests) must be
      recreated, not migrated; only local throwaway databases did.
- [x] Complaints Resolution v1 (D-0039): `/complaints`, `/admin/complaints`, rule-based
      triage, staff-only draft, nothing sent.
- [ ] Complaints, from the independent security reviews (2026-10-10/11), still open:
      a real alert (needs an email provider; today there is only the attention count),
      paging beyond 200, keeping the staff note and draft text in the history, a limit
      on newlines in a complaint, no cap on the number of accounts that can file
      (queue flooding with "lawyer"), the staff note being visible to the author as soon
      as it is saved (before the status is resolved; intended, but say so in the UI),
      and the English article title appearing inside the Arabic draft.
- [ ] Complaints follow-ups: a link from the site header, a history view on the staff
      page, a staff notification, a complaints policy article (staff must write and
      verify it), retention rules, legal review, and a native Arabic read of
      `src/components/complaints/complaints-copy.ts` (`ar`).
- [x] Admissions v1 (D-0040): `/admin/admissions`, drafts for staff review, nothing sent.
- [ ] Admissions follow-ups: sending (needs an email provider, verified college contact
      addresses with a named verifier, and a decision on which student details a
      college may be sent), reminders for unanswered enquiries, a recheck when the
      application changes, paging beyond 200, a native Arabic read of
      `src/components/admissions/admissions-copy.ts` (`ar`), legal review of sharing
      student details with colleges.
- [ ] Admissions, accepted by design or left open after the security review: the same
      administrator can prepare, approve, mark sent and record the reply (no second
      person); a wrongly typed "sent" or "response" note cannot be corrected (audit-friendly,
      but unforgiving); deleting an application deletes its enquiries and history; no paging
      past 200; the list payload carries full message bodies; flags such as
      `age_out_of_range` are derived facts about a student visible to administrators.
- [ ] Admissions: if "who approved it" must outlive the staff account, record the
      approver's name or email on the enquiry (today deleting the account clears
      `approved_by_user_id`, and the time and the history stay); decide whether a
      sent enquiry should survive deleting its application (today it does not).
- [ ] Plan for the other four agents: `docs/AGENT_ROADMAP.md` (next: Pricing and Database).
- [ ] A real Gemini check: set `GEMINI_API_KEY` and `GEMINI_MODEL`, run the
      check on the overview, read the result. Until then Gemini is unverified.
- [ ] Native Arabic read of `src/components/advisor/advisor-copy.ts` (`ar`).
- [ ] UI for agent configuration and implementation status (API exists).
- [ ] Retention/purge job for `ai_agent_events`; rate limits on admin agent routes.
- [ ] Native Arabic read of every string in
      `src/components/admin/agents/agents-copy.ts` (`ar`).
- [ ] Add a Control Room link to the site header (left out: header links are
      audited at several widths).

---

## Next, in order

0. **Work the school-claims queue, and consider email-domain checks.**
   Claims wait for an administrator at `/admin/claims` (D-0022). Make the
   first administrator at `/admin/bootstrap`, or with `pnpm admin:promote <email>`
   (D-0052). Once an email
   provider exists, confirming a claim by mail to the school's own domain
   would take most of the manual work out.
1. **Notifications (email).** Messages and status changes are only seen
   when someone opens the application. This is the biggest gap in the loop
   a family actually experiences. Needs the email provider above.
2. **Guardianship: done** (D-0023). Next to it: notify the student of a
   request once email exists.
3. **Agent applications: done** (D-0026). An agent asks, the student
   accepts, and the agent applies for them; revoking removes the agent from
   the student's applications. Next to it: an agency with several staff
   sharing students.
4. **Rate limiting at the edge for public reads** (search, school pages).
   Sign-in, registration and messaging are limited in Postgres (D-0021).
5. **Bearer tokens for the mobile app: done** (D-0024). `POST /api/v1/auth/token`
   returns a token; every route accepts `Authorization: Bearer`. Next to it:
   a device list so a user can see and revoke their app sessions.
6. **Arabic review by a native speaker.** Every page is translated in a
   white Gulf register; a fluent reviewer should read it before launch,
   especially the journey, payment-safety and compliance lines. The full list
   of strings nobody native has read yet is under "W10: final QA" below.
7. **Document upload** (passport, offer letter). Needs a storage provider
   decision (D-0007) and the access log that already exists in the schema.
8. **Promotion code redemption.** Schema exists; no logic.
9. **Admin moderation** of listings and accounts. School claims are done
   (D-0022).
10. **School self-service**: editing their own courses and prices.

---

## Administrator sign-in and the agency pause (D-0052)

- [ ] **PROPOSED, NOT DONE, needs the owner's approval: delete the dormant
      human-agent ("agency") code.** Agency sign-up and sign-in are paused behind
      `AGENCY_SIGN_IN_ENABLED` (`src/server/domain/agency-access.ts`), nothing was
      deleted. If the owner decides agencies are not coming back: remove
      `agent_links`, `agent_profiles` and the `agent` role value (a migration, after
      deciding what happens to existing rows), `agent-links.service.ts`,
      `src/app/api/v1/agent-links`, `src/components/agents/`, the agent branches of
      `canAccessApplication` and `visibleApplicationsScope` (change both or neither),
      the dashboard and school-page agent copy, `AGENCY_SIGN_IN_ENABLED`, and the
      agent tests. Do not touch the AI agents (`ai_agent*`), which are unrelated.
- [ ] Agency wording that is left (the rest was reworded or hidden behind
      `AGENCY_SIGN_IN_ENABLED` on 2026-10-17): the dashboard's agency labels and
      `src/components/agents/`, the dormant agent apply-card text, and the
      how-it-works FAQ answer about linking. If the switch is turned back on, the
      privacy notice, terms, how-it-works intro and apply-card need the agency
      wording put back (`tests/unit/agency-paused-copy.test.tsx` stops applying then).
- [ ] **Owner / deploy:** the client address for rate limits comes from `x-real-ip`
      and `x-forwarded-for`; this is only trustworthy behind a proxy that overwrites
      them (Vercel does). Do not serve the site from anywhere else without that.
      Set `SECURITY_LOG_KEY` so audit fingerprints correlate across instances.
- [ ] A print-only view of the recovery codes (today the header and footer are
      hidden when printing, and the explanatory text, but it is still the whole page).
- [ ] WebAuthn / passkeys for administrators (a better second factor than TOTP; needs
      a library and device testing).
- [ ] A QR code on the authenticator setup page (today: the base32 key and an
      `otpauth://` link). Needs a QR library or a small encoder.
- [ ] A way to list and review `admin_audit_events` (there is no page; read it in SQL).
- [ ] Email on administrator sign-in events and a real password reset, once an email
      provider exists.
- [ ] The bootstrap page was checked in a browser by hand only; the end-to-end
      database always has administrators. A spec guarded by `E2E_BOOTSTRAP_TOKEN`
      (`tests/e2e/admin-bootstrap.spec.ts`) runs it against a server started with
      the token and an empty set of administrators. It covers the interrupted-setup
      recovery (reload mid-enrolment, open `/admin/bootstrap` again, same key).
- [ ] Known limits from the third review (D-0052), left as they are:
      `tokenDigest` is an unkeyed 48-bit SHA-256 prefix (fine for a 32+ character
      random token; a weak token would be guessable from the audit table, which is why
      patterned tokens are refused); challenges, throttle rows and audit rows grow
      without a bound under address rotation (only some are swept); a bearer token is
      still accepted for an administrator session where one exists; `agency_paused`
      tells the holder of a right password that the account is an agency one;
      clients behind one shared address (NAT) share the per-address allowances, so
      one wrong guesser can briefly slow a colleague (the pair and account limits
      keep it to that address).
- [ ] Known limits of the bootstrap allowance, from the security review of the
      failures-only change (accepted, not changed):
      (1) `releaseAttempt` decrements the CURRENT window row, so a success that
      straddles an hour boundary can hand back one guess (the caller needs the
      32+ character token, so practically nil);
      (2) a throttle reply reveals that the token was right only while the shared
      right-token-failure allowance (20 an hour) is full, as before this change
      apart from the reason name;
      (3) the allowance is given back after the promotion committed, so a database
      error at that moment answers 500 although the account is now an
      administrator (recovery is the documented re-entry of the same details);
      (4) a missing or unparseable client address maps to one shared `unknown`
      bucket, and behind another proxy in front of Vercel everyone shares the
      edge address.
- [ ] Reviewed and deliberately not done (D-0052 "Known limits"): a second page-level
      admin guard (M6), the minor UI items U7 and U9, a 30-minute first-setup
      challenge (needs a migration; the 24-hour resume window covers it).

---

## Redesign follow-ups (D-0030)

Deferred from the W0 design-system reviews; each names the wave that owns it.

- **W1 (done):** header and footer touch targets, skip link, favicon, designed
  404 and error states. **Still open:** wiring the loading skeletons
  (`PageSkeleton`, `ResultsSkeleton`) needs a no-JavaScript-safe approach, since
  `loading.tsx` hides the page without JS and turns a `notFound()` into a 200;
  (the hero gradient and CTA slab went in W3); remove legacy aliases page by page
  (finished W7). Icons: SVG (`icon.svg`), `favicon.ico` (32px) and a 180px
  `apple-icon.png`, all the same arch mark.
- **W1 fix pass, deferred:**
  - _Inert page behind the phone menu (M6)._ While the phone menu is open,
    swipe-navigating screen readers can still reach `<main>` and the footer
    behind the full-screen panel (closing on `focusout` covers only Tab). Set
    `inert` on the header's siblings while it is open, or document it as a
    disclosure.
  - _Loading-state strategy._ A root or `/schools` `loading.tsx` turns
    `notFound()` into a streamed 200 and hides the page without JavaScript.
    Recommended: pending UI for client transitions only (`useLinkStatus` on the
    header and card links, a pending state on the search form), which leaves
    the SSR response and its status untouched; a page-local `<Suspense>` placed
    after the `notFound()` checks is the other safe option (JS-on users only).
    Then wire `PageSkeleton` / `ResultsSkeleton` to it.
- **W2 review, deferred to W4:** `search-controls.tsx` drops level, price and
  duration when another filter changes; removed in W4.
- **Application access rule (authz review):** consider a database check that
  `applications.student_user_id` is a student or parent role
  account (a trigger, since it crosses a table). Today only the service layer
  stops a school or admin account being an application's student, and
  `visibleApplicationsScope` fails closed for one where `canAccessApplication`
  would allow it.
- **W3 (partly addressed, W8):** a CityCard carries a `band-line` hairline, so
  in dark mode its edge reads at 1.19:1 against paper; that is only partly
  enough. The dark page is close to one black field (band and sunken are both
  1.04:1 against paper, and the hero panel is 1.11:1 against the band). W8 should
  consider a lighter dark `surface-sunken` or `band` step.
- **W3/W8, not changed:** two solid-cobalt actions share the first viewport at
  1440 (the header's Create account and the hero's Search), and on a 390x844
  phone the display headline pushes Search below the fold. Decide whether the
  header CTA goes outline on `/` and whether the display size steps down on a
  phone.
- **D-0030 note:** the clause that keeps the `--bk-primary*` properties "so the
  hero WebGL panel keeps reading a valid colour" is spent: W3 deleted the panel
  and the properties. The record is not edited (records are append-only).
- **W3, for W4 (done in W4):** `/schools` forwards and offers `minPrice`,
  `maxPrice`, `minDuration`, `maxDuration` and `level`, and the API has an
  optional `priceUnit` so "per week" is enforced. The finder sends
  `priceUnit=per_week`.
- **W4, follow-ups (after the W4 review fix pass):**
  - Search `prices` now carry a `unit` and are one line per (currency, unit);
    the card, school page, compare table and dashboard label each line with its
    own unit, and `priceUnit` limits the lines to the filter's unit and bounds.
    A price SORT without `priceUnit` still orders by the lowest over every unit.
  - Seeded schools no longer have cover images or gallery rows (migration
    0008 clears old databases); the card shows the city tile. The
    `public/seed/placeholder-*.svg` files are unused by the app (only two
    integration tests quote their paths as data, so they were kept in W10). The
    school page has no gallery for seeded schools until real photographs exist;
    when W5 designs the gallery it needs a dark-mode treatment for any
    placeholder artwork.
  - The filter panel does not show a live count ("Show 12 schools"); it needs a
    count endpoint or a client search call.
  - e2e pagination needs more than 20 schools: `pnpm e2e:pager add|remove`
    inserts 22 "Zz Pager NN" schools for the tests that need them.
  - Native Arabic read of the new `/schools` strings (`search-copy.ts`): the
    level names, "الاعتمادات حسب ما يذكره المعهد:", the empty-state suggestion
    "شيل «...» عشان تشوف ...", the toasts, "حصص أسبوعيًا", the decimal-places
    error, and the invalid level / course type / currency / sort messages.
  - **Deferred from the W4 review:**
    - M15: on a short laptop screen (about 600px high) the sticky sidebar shows
      about three fields above its footer, with no scroll affordance. Add a fade
      or shadow at the scroll edge, or apply `lg:max-h` only from a minimum
      viewport height.
    - The city tile repeats the city and country that the card's MetaLine shows
      beside it. Decide whether the tile or the line should drop it.
    - On desktop the empty state shows two cobalt primaries (the panel's Apply
      and the empty state's "Clear filters"), against the one-accent rule.
    - `/api/v1/schools` builds its params object with a plain `{}`: a repeated
      key silently takes the last value and `?__proto__=1` is ignored, so
      `.strict()` is bypassed for those keys (not a leak, not a 500). Use a
      null-prototype object or a Map and reject duplicate keys.
    - The price-sort subquery ignores course type, level and duration (it uses
      the unit and price bounds only), by design: those narrow which schools
      match, not which price a school quotes.
- **W3, for W7 (done in W7a):** the FAQ moved from the homepage to `/how-it-works`,
  so the D-0030 FAQ rule is met and there is no exception left.
- **W5, follow-ups:**
  - AnchorTabs now lines up with the page gutter (`contained`); an overflow cue
    (a fade at the scrolling edge on a phone) is still open.
  - `CourseCard` takes a `courseHref`; W6 passes the course page there (done:
    "View course" is the card's secondary action and the "Select" controls and
    the school-page application panel are gone).
  - `SchoolDetailResult` now carries `courseTypes`, `lessonsPerWeek`,
    `minEntryLevel`, `ageRange` and `weeks` (null when no published course),
    built by the same query as the search result. It is a second statement run
    beside the course list, so a course published or unpublished in the gap
    between them can make the two disagree for that one request (the review saw
    42 of 400 concurrent calls while a course was being flipped). Accepted: it
    is display-only (the facts band against the course list, never a quote or
    an application, which re-read the course) and rare (it needs an edit at the
    same moment as a page view). Fix it by folding both into one statement or a
    repeatable-read transaction if the catalogue ever gets live editing.
  - Native Arabic read of the new strings in `school-copy.ts`: the tab labels,
    "عن المعهد", the overview line, "مرة وحدة", the accommodation note, the
    error messages, "الأسعار بعملة" in the bar, "اختر دورة", "اختر الدورة أول.",
    "سجّل دخولك", and the phrases "نظرة عامة" and "في هذه الصفحة" (MSA register).
  - The unit is cut off in the closed course `<select>` at 390 in Arabic (a
    native select clips its text); the full text shows in the open list.
  - In dark mode the ink band (#05070a) and paper (#0b0d11) are close, so the
    band's edge nearly disappears; a W0 token choice to revisit in W9.
    (Done in W7a: D-0031 lifts the dark band to #1C222D.)
  - `pnpm e2e:school-page add|remove` inserts the "Zz Page ..." fixture schools
    (photographs, two currencies, eight courses; and a bare one) that
    `school-page.spec.ts` drives.
  - A school with only a cover photograph shows it as a one-photo gallery
    (unit-tested); no seeded school has one.
- **W6, follow-ups:**
  - `ApplicationService.create` already accepts an optional `intendedStartDate`
    (stored as `applications.intended_start_date`), so a start-date picker on
    the course page is a small follow-up; W6 deliberately shows none.
  - Contract change: `durationWeeks` is required for a per-week course and must
    lie inside the course's `minWeeks..maxWeeks` (422 `validation_failed`
    otherwise). Documented in `docs/ARCHITECTURE.md`. A native client that
    omitted the weeks must now send them.
  - `otherCourses` on the course endpoint is now whole `CourseSummary` objects.
  - **Needs a native Arabic reader**, the new strings in `course-copy.ts` (the
    page, the quote and the apply card: "قدّم على هذه الدورة", "عرض السعر",
    "الرسوم الدراسية", "سعر الدورة كاملة", "رسوم التسجيل، تُدفع مرة وحدة",
    "الإجمالي لمدة …", "السكن، غير داخل في هذا العرض", "يُدفع للمعهد، وما ينضاف
    على الإجمالي.", "مدد شائعة", "اكتب عدد أسابيع صحيح، من … إلى …", "سجّل
    دخولك للتقديم", "قدّم", "… إجمالي · …", "اختر عدد الأسابيع", "غير معلنة",
    "تُدفع مرة وحدة", "شوف خيارات السكن اللي يعرضها المعهد", "دورات ثانية في
    هذا المعهد") and in `school-copy.ts` ("اختر دورة", the "ChooseCourse" lead,
    and the Arabic message for a rejected duration, `errors.weeksRange`).
  - A native modal `<dialog>` lets Tab move past its last control to the
    browser's own chrome and come back; the page behind is inert, which is what
    the sheet e2e asserts. A strict wrap-around would be a change to
    `use-modal-dialog.ts` (W0), not done here.
  - (Superseded in round two) The apply card is no longer sticky and has no
    inner scroll; e2e proves Start is reachable at 1280x720, 1366x768 and
    1440x900 with a stay chosen and after a 409.
- **W6 review fix pass, follow-ups:**
  - Database: add `CHECK (price_unit in ('per_week','per_course'))` on
    `courses` as `NOT VALID`, then `VALIDATE` it, after a production audit of
    `courses.price_unit` (a failing migration would break the deploy, so it was
    not added with the code that now treats such a row as a 500).
  - (BE-M7) CHECKs on `applications`: `quoted_total_minor >= 0`, and
    `quoted_total_minor` and `quoted_currency` both null or both set.
  - (BE-M9) Move the linked-students filter out of `src/lib/linked-students.ts`
    into `ApplicationService.applicableStudents` and a `/api/v1` route, so a
    native app gets the same "who can I apply for" list (fits W7b).
  - (UI M9) Desktop without JavaScript: the card's sign-in link keeps the
    defaults it was drawn with, not what was typed. A GET form to `/login` with
    a hidden `next` would carry them; not done.
  - (UI M11) A signed-in visitor's phone bar, and the room it reserves, arrive
    after hydration (its button needs a script), so the footer shifts a beat
    late. Reserving the room in CSS for a signed-in viewer would avoid it.
  - The nav label "في هذه الصفحة" on the school page (W5) still uses the formal
    demonstrative; the Gulf register elsewhere says "هذي".
  - **Arabic strings changed in this pass, for the native read:** the register
    ("هذي الدورة" for "هذه") in the apply card heading, the sheet title and the
    fixed-length line; the apply action is now one term ("قدّم" on the bar and
    sheet, "قدّم طلبك" on the button, replacing "بدء الطلب"); the bar total
    now reads "الإجمالي UK£ 540.00 · أسبوعان"; `weeksRange` ("مدة هذي الدورة من 2
    إلى 4 أسابيع. اختر مدة ضمن هذا النطاق." with the right noun form for the
    maximum); and the new "الإجمالي كبير وما نقدر نسجّله. اختر عدد أسابيع أقل.",
    "تغيّر السعر من وقت ما فتحت الصفحة. الإجمالي الجديد ظاهر قدامك، راجعه وقدّم
    مرة ثانية." and "ما نقدر نعرض سعر لهذي الدورة حاليًا. اختر دورة ثانية.".
    The unused "عرض السعر" heading was removed.
- **W6 round two, follow-ups:**
  - Fine-pointer target sizes: the sheet's Close button and the `FilterChip`
    weeks presets are 36px under a mouse (44px under a coarse pointer). That is
    the design system's own `sm` rule (36px mouse, 44px touch, WCAG 2.2 AA asks
    24px), not a W6 choice, so it is not changed here; revisit for all `sm`
    controls in W9 if a narrow desktop window should get the touch size.
  - Desktop without JavaScript: the weeks field and chips still draw and cannot
    be used (Start is disabled; the sign-in link keeps its drawn defaults).
    Dimming them before hydration would flash on every normal load; a GET form
    to `/login` with a hidden `next` would carry the defaults. Not done.
  - The phone sheet at 375x667 with an error showing leaves the body about
    200px; the total and the button stay in view (e2e), so it is left.
  - Arabic: the oblique dual ("أسبوعين", "معهدين") after a preposition or as an
    object is now `arabicCount(..., { oblique: true })`. Strings changed for the
    native read: "الإجمالي لمدة أسبوعين", "اكتب أسبوعين أو أكثر.", "اكتب
    أسبوعين.", "من 1 إلى أسبوعين" (the range hints and the filter chip, and
    "حتى أسبوعين"), "عشان تشوف معهدين", and the new "اختر عدد أسابيع ضمن المدة
    اللي فوق عشان يظهر الإجمالي.".
- **W9 (done in W9, see the "W9" section below):** the component items from the W0 reviews are closed.
- **Needs a native Arabic reader:** the new strings in RangeInputs, Stepper,
  ErrorState and the dev page (register, "معلومة"/"عادي" badge words, "الوصول").
- **Toast during a modal** is inert by design of `showModal()`; documented, not
  fixable inside the component.

## Security hardening, before real users

- [x] Content-Security-Policy with a per-request nonce (`src/proxy.ts`, D-0042)
- [x] HSTS (`next.config.ts`; add `preload` only once the domain is final)
- [x] Row-level security: a documented decision not to, for now (D-0041)
- [x] Least-privilege database role: script and docs written; applying it to
      production is on the owner's list above
- [x] Structured logging with a redaction policy (`security-log.ts`); shipping
      and alerting are not built
- [x] Privacy notice, terms, cookie notice, consent capture. Retention
      schedule: not written.
- [ ] Data export and erasure (PDPL): requests are recorded and answered
      (D-0044); a tool that does the erasing and the export is not built
- [ ] A change-password form (signed in). Password reset by email is built
      (D-0073) and ends every session.
- [ ] Decide whether an unverified email address should limit anything
      (D-0073: today nothing is gated on `email_verified_at`).
- [ ] A per-person opt-out for application notice emails (D-0073).
- [ ] Native Arabic read of the legal pages, the Privacy requests page and the
      registration consent strings (`legal-copy.ts`, `privacy-copy.ts`,
      `auth-copy.ts`: `agree*`, `termsRequired`, `childNote`)
- [ ] A security test pass: privilege escalation and direct object
      references across every `/api/v1` route

Deferred from the fifth and sixth reviews (2026-09-29); every Critical and
Important finding was fixed (D-0027 to D-0029):

- [x] Sign-in lockout: now keyed on email and client address together, with a
      looser per-email hourly ceiling (2026-10-10)
- [ ] Self-hosting only: `X-Forwarded-For` is trusted as sent, which
      bypasses the per-address registration limit. On Vercel the platform
      sets it. Trust it only behind a known proxy.
- [ ] Mark-as-read stamps "now", so a message arriving between render and
      mark is counted read unseen. Mark read up to the newest message
      shown.
- [x] `/api/v1/health` shows status words only in public (2026-10-10)
- [ ] School search matches the English name only; typing a school's
      Arabic name finds nothing.
- [ ] The school sees an agent's messages on the applicant side under the
      agent's name, but the student gets no unread count for them, and the
      application page does not say which student an agent is looking at.
- [ ] Administrators cannot list active school memberships, so revoking
      an approved claim needs its id from the database.
- [ ] Tests for the create/revoke races: the share locks in
      `ApplicationService.create` are verified by hand, not by a test.
- [ ] A link reopened after the cooldown keeps its original `created_at`,
      so it sorts as old in the student's list.
- [ ] An administrator's unread count includes its own messages;
      `pnpm admin:promote` leaves the account's old memberships in place.

## W7a: compare, how it works, auth, consent surfaces

Done on `claude/w7a-compare-howitworks-auth`. Shared files touched additively:
`site-copy.ts` (one key), header and footer (one link each), `home-copy.ts`
(stages and FAQ moved out), `SaveSchoolButton.tsx` (its shortlist helper moved
to `shortlist-client.ts`, behaviour unchanged).

- **Native Arabic read, new strings (Gulf register, no em dashes).**
  - Site chrome: nav and footer "كيف نشتغل".
  - `/how-it-works` (`how-it-works-copy.ts`): every sentence, in particular
    the "what we do / do not do" lists, the parents and agents section, the
    reworded parent FAQ answer, and the page hero and lead.
  - `/compare` (`compare-copy.ts`): "ما حفظت أي معهد للحين",
    "ما فيه حد للعمر", "المعاهد المحفوظة" (list label). Reused as they were:
    "الاعتمادات حسب ما يذكره المعهد" (now the row label), "لم تُذكر",
    "غير محدد", the remove label and toasts from the school card.
  - `/login` and `/register` (`auth-copy.ts`): the field errors
    ("اكتب اسمك الأول.", "اكتب بريد إلكتروني صحيح، مثل name@example.com.",
    "استخدم 10 أحرف على الأقل.", "اختر المعهد اللي تمثّله.",
    "هذا البريد الإلكتروني عنده حساب."), the ink panel titles and bullets, and
    "كيف تشتغل بريدج نولدج".
  - Consent panels: the badge "بانتظار ردك".
- **FAQ answer changed.** "Can a parent apply for their child?" no longer says
  linking "isn't available yet": linking exists (D-0023). Every other FAQ
  answer moved word for word.
- **Compare no longer shows** active course count, year founded or the school's
  summary (the W7a brief lists the rows; those three were not in it). Say so
  if a family needs them back.
- **Compare remove is new on the page.** The old page had no remove control
  (the component's optional prop was never passed). It now deletes every
  shortlist row for the school through the existing API, toasts, and moves
  focus to the heading.
- **Admin claims now confirm first** (review fix): Approve and Reject open the
  existing `Dialog` naming the school and the claimant; cancel returns focus
  to the button; a saved decision is announced in the toast region and focus
  moves to the heading. The card buttons are secondary, named with the school.
- **Header at 1024px.** Checked in the review: the fourth link fits at 1024,
  1100 and 1280, EN and AR.
- Cookie note for e2e authors: the session cookie is `Secure`, which an
  API request context does not send over http. Specs that sign in without the
  form call the API from inside a page (`page.evaluate(fetch)`).

### W7a review fix pass, for the native Arabic read and later waves

- **Arabic strings to read.** Changed from the dialect verb "انشال/انحفظ" to
  "تمت الإزالة من المعاهد المحفوظة" (also the removed-with-courses toast and
  the family "removed" label) and "تم حفظ المعهد"; check these suit the Gulf
  register you want. New: the claim confirm dialog (titles, bodies, "المعهد",
  "الحساب", "إلغاء", "تمت الموافقة على مطالبة ..."/"تم رفض مطالبة ..."), the
  register panel bullets ("المعاهد اللي تحفظها تظل في حسابك، وتقارن بينها
  بعدين." and "ولي الأمر أو المستشار ما يتربط بحساب الطالب إلا إذا وافق
  الطالب."), and the login panel title now "حسابك يحفظ لك مكانك" (was "...كل
  شي", broader than the English "keeps your place").
- **Duplicate email** now says one sentence in the alert and at the field
  (English "An account with that email already exists."; Arabic
  "فيه حساب مسجّل بهذا البريد الإلكتروني."). Both are still announced.
- **Dark band lifted** (D-0031): `band` `#1C222D`, `band-line` `#2E3542`. The
  earlier W3/W8 note about the band vanishing is closed.
- **Left as the design system says:** the compare remove button is 36px with a
  mouse and 44px on touch (IconButton `sm`); the header's language and sign-in
  buttons are also 36px with a mouse. Make `md` the default for a lone icon
  button only if that rule changes.
- **Deferred, not small:** no scroll hint when the compare table scrolls inside
  its box (four or more schools between 1024 and about 1200px); the admin
  claims page shows the city and country in English on the Arabic page (the
  claims service returns only the English names); the old pending claims in a
  long queue would benefit from a count in the heading.

## W7b: dashboard, application page, school queue

Done in W7b (restyle and re-structure; no service, route or contract change):

- `/dashboard`: a next-step card (`nextStepFor`, pure and tested), applications
  as cards with a status Badge, the STORED quoted total with its unit in the
  label, an unread badge, a saved-schools summary aside, designed empty states.
- `/applications/[id]`: breadcrumbs, a quote block (stored total, ISO code,
  weeks covered), the journey as a numbered rail 01 to 09, the withdraw / reject
  / rescind confirmation on the W0 `Dialog`, message bubbles on the new tokens,
  a W0 `Textarea` composer with a polite "Message sent." status line, and a
  Demo badge on the flight simulation.
- `/school`: the queue as cards with status Badges; claim states as Badges.
- `globals.css` no longer lets Tailwind scan `docs/`, `.claude/`, `CLAUDE.md`,
  `AGENTS.md` or `README.md` (`@source not`), so the quoted wrong examples no
  longer compile into dead rules (`border-radius:--radius-card` is gone from
  the shipped CSS). This closes the W9 item above.
- Not done here, by instruction: removing the legacy token aliases (a separate
  W7c step after W7a and W7b merge, with its own decision record). Nothing W7b
  touched uses a legacy name.
- W7c (D-0032): the legacy token aliases are removed and a unit test guards
  `src/`. Nothing was deferred. (Older unit tests still quote the removed names
  in `not.toMatch` assertions; that is deliberate and outside `src/`.)

Follow-ups and honest limits:

- **The brief's "resubmit" does not exist.** `withdrawn` is terminal in the
  state machine (`TRANSITIONS.withdrawn = []`), so there is no apply, submit,
  withdraw, resubmit flow; a family starts a new application. The e2e keeps the
  withdraw confirmation and its focus rules.
- An application's quote label says "for N weeks" from `duration_weeks` and says
  only "Quoted total" when that is null: `ApplicationSummary` carries no price
  unit, so a per-course total and an older per-week application with no stored
  weeks cannot be told apart. Adding `priceUnit` to the summary would let the
  label say "whole course" (a service change, not made here).
- The confirm dialog is mounted only while it asks (so its question is not in
  the page otherwise, which the Arabic e2e asserts with `toHaveCount(0)`), and
  `ConfirmAction` moves focus to the safe choice in an effect that runs after
  the dialog's own `showModal()`.
- The "current" step on the rail is the server's `currentStage` while that step
  is open (see `currentJourneyStage`); `current_stage` is only advanced by
  status changes, so after the flight or visa steps are completed the rail falls
  back to the first step still in progress.
- Pending guardian and agent link requests drive the dashboard's "answer the
  request" step; there is still no email, so a student only learns of one by
  signing in.
- **Review fix pass (W7b round 2).** Fixed: long unbroken names no longer push
  the school queue, the school's application page, a parent's dashboard or the
  thread sideways (`wrap-anywhere`, `min-w-0`; e2e with a 51-letter name at 390
  and 1440 in both languages); a step before the current one no longer reads
  "In progress" (`railStates`: it is "Earlier step", with its own marker); the
  dashboard links and the confirm triggers are 36px with a mouse and 44px on
  touch; the other side's bubble has a hairline; one Arabic quote term; a draft
  says "Total when you started"; the next-step subject no longer uses a
  possessive; the length fact is not repeated beside the quote; the `#family`
  and `#representation` targets take focus. Deferred: (a) the application page's
  note ("the price you were quoted when you applied") and QuoteBlock label still
  read as a firm quote on a draft; (b) stage descriptions are in the applicant's
  voice when a school reads them (pre-existing; needs school-voice strings in
  both languages); (c) `FamilyLinks` and `AgentLinks` (W7a's files) got one class each (`wrap-anywhere` on the person's name) so a long linked name cannot widen the dashboard; W7a should keep it when it restyles them;
  (d) a per-course price with `duration_weeks` set (only possible through the
  API; the web form sends none) would read "for N weeks"; (e) the native date
  input shows `mm/dd/yyyy` on an Arabic page (browser behaviour).
- **Needs a native Arabic reader**, the new strings. Dashboard
  (`dashboard-copy.ts`): "خطوتك الجاية", "وصلك عرض قبول من …", "افتح الطلب وراجع
  العرض، وبعدها اقبله عشان تكمّل.", "راجع العرض", "… بانتظار المستندات", "افتح
  الطلب وراسل المعهد عن اللي يحتاجه.", "اقرأها ورد عليها من الطلب.", "اقرأ
  الرسائل", "فيه طلب ينتظر ردك", "ولي أمرك طلب يربط حسابه بحسابك. اقبله أو
  ارفضه من القسم اللي تحت.", "مستشار أو وكالة طلب يمثّلك. …", "شوف الطلب",
  "أرسل طلبك إلى …" / "أرسل الطلب إلى …", "المسودة محفوظة هنا، والمعهد ما يشوفها
  إلا لما ترسلها.", "راجع وأرسل", "كمّل رحلتك مع …", "افتح الطلب وكمّل المراحل
  الجاية: إرشادات التأشيرة والسكن والرحلة.", "كمّل", "… قدّم قبول مشروط",
  "المعهد بيأكد القبول لما تكتمل الشروط. شوف الطلب ورسائله عشان تعرف المطلوب.",
  "بانتظار …", "المعهد يراجع الطلب. القرار يظهر في الطلب، وما فيه تنبيهات
  بالإيميل للحين.", "مسجّل في …", "افتح الطلب عشان تشوف الرحلة والرسائل.",
  "اربط حساب ولدك أو بنتك", "اربط حساب", "اطلب من طالب يوافق إنك تمثّله",
  "الوكيل يقدّم بس عن طالب وافق عليه. أرسل طلب من القسم اللي تحت.", "أضف طالب",
  "دوّر على معهد وقدّم عن طالب مربوط معك", "افتح صفحة دورة واختر الطالب من
  «التقديم عن».", "دوّر على معهد وابدأ طلبك", "تبدأه بدقيقة، وتقدر تخليه
  مسودة.", "طلب {اسم}", and the split empty states ("ما عندك طلبات للحين",
  "دوّر على معهد وابدأ الطلب لولدك أو بنتك بعد ما يتربط حسابهم، ما ياخذ إلا
  دقيقة.", "ما حفظت شي للحين"). Shared (`application-copy.ts`): "السعر
  المعروض" (the same term as the application page), "السعر المعروض لمدة …", "لمدة …",
  "الإجمالي وقت ما بدأت الطلب" (a draft) and, on the rail, "مرحلة سابقة". Application page: "المدة"
  (only when there is no quote), "تاريخ البدء". Journey: "تجريبي" (the Demo badge) and "تم إرسال الرسالة.".

## W8: motion pass

Done in W8 (D-0034 for the motion rules, D-0033 for the dark surfaces and the
two first-viewport decisions); the design system's "Motion" section is the
reference.

- Token discipline is a test: `tests/unit/motion-tokens.test.ts` scans `src/`
  for any duration or easing that is not a token.
- `/schools` filter, sort and chip changes cross-fade the results in a
  same-document View Transition (`src/lib/view-transition.ts`); a school card's
  picture and name morph into the school page's picture and heading. Cross-
  document transitions were not adopted (Next navigates in the same document).
- Homepage and how-it-works headlines rise out of a line mask once
  (`MaskedHeading`, by word; never for Arabic mixed with Latin or digits).
- Card cues on hover and keyboard focus (school card "View school", course card
  arrow), press feedback on buttons, toast exit and de-duplication, dialog and
  sheet exit before `close()`, a logical (RTL-mirrored) sheet direction.
- Toasts added for: submitting and withdrawing an application, and the price
  moving on a course page (`quote_changed`, raised only when the phone sheet is
  not open, because a toast cannot be seen from behind a modal).
- Dark surfaces lifted (band 1.37:1 against paper); the header's Create account
  is outlined on `/`; the display headline steps down on a phone.

Arabic strings to read (new in W8, for the native read):

- "شوف المعهد" (the card's hover cue; the course card's existing "شوف الدورة" is
  its sibling).
- Toasts, now without a full stop like the existing ones ("تم حفظ المعهد"):
  "تم إرسال الطلب" (application submitted), "تم سحب الطلب" (application
  withdrawn), "تغيّر السعر، راجع الإجمالي الجديد" (the price changed, check the
  new total; the full stop between the two clauses became a comma). The longer alert "تغيّر السعر من وقت ما فتحت
  الصفحة ..." is unchanged.

Follow-ups and honest limits:

- **The page cannot be clicked while a View Transition runs** (120 ms for a
  filter change, 320 ms for a card), and not at all while one waits for the
  server (capped at 0.2 s, 0.6 s for a card). That is the browser, not a choice. A slow server
  therefore gets no animation rather than a longer freeze.
- **The Arabic webfonts are preloaded** (`layout.tsx`, as a `Link` header with
  the build's hashed file names, which are the ones the CSS uses), so a normal
  load has no swap and no layout shift: the home page measures 0.001 at every
  width from 320 to 440px, every 2px. That replaced tuning the fallback, which
  cannot be made right on every device (the 600 face was 93% and about 17% too
  wide against Plex Sans Arabic 600; it is now 79%, exact only where
  `local("DejaVu Sans Bold")` exists, and the CI runner lacks it). A late
  font (a slow connection) still swaps, and still shifts by a line in a band a
  few pixels wide; the Arabic display size (2.4375rem) puts that band at 414 to
  422px here. The held-fonts test in `homepage.spec.ts` checks this case where
  the fallback face resolves, and annotates where it does not.
- **The withdraw and reject confirm dialogs in the application journey are
  mounted only while asking** (`{asking && <Dialog open />}`), so they have an
  entrance and no exit. Keeping them mounted would put the question in the page
  at all times, which the page deliberately avoids.
- **The withdraw toast waits for the confirm dialog to be gone** (the refresh
  that changes the status removes it; `JourneyTimeline` raises the toast then,
  and an e2e test checks no modal dialog is open when it appears). Reject and
  rescind raise no toast; the admin claim decision raises its toast from
  `onClosed`, or one tick after unmount.
- On a 360px-wide phone the English headline is four lines and the search
  button ends at 873px (the 390x844 case, decided in D-0033, ends at 836px).
- A touch device with a keyboard (hover: none) never sees the card cue; it is
  decoration for something already on the card.
- No motion on the `/dev/design-system` reference page was added for the new
  patterns beyond the existing overlays and toasts.

## W9: accessibility and performance

Done in W9 (D-0035; the design system's Accessibility section is the reference):

- [x] **Axe audit as a test**: `tests/e2e/a11y.spec.ts`, WCAG 2.2 A and AA plus
      best practice, every public and signed-in page and open state (phone menu,
      desktop menus, filter sheet, apply sheet, confirm dialogs, toasts, error
      forms), EN and AR, light and dark, 390 and 1440 (320 and 1024 where it
      matters). No rule disabled. Violations found and fixed: duplicate
      landmark names and unreachable scroll regions on the design-system page,
      two h1s on the failure page.
- [x] **Fine-pointer target size**: two tiers (D-0035); primary actions are
      44px for every pointer. Documented in the design system. (Closes the W6
      round-two item.)
- [x] **Inert page behind the phone menu** (W1 deferred M6).
- [x] **Heading order and landmarks**: asserted on every audited page (one h1,
      one main, a name on every nav, aside and region).
- [x] **Focus management and ring**: sheet, dialog, menu, toast return focus
      (e2e); the ring is measured against the surface it is drawn on on four
      pages in both themes, and the status fills were added to the token pairs.
- [x] **Reduced motion, forced colours, zoom**: reflow at 640 and 320px wide
      (200% and 400% of 1280) in both languages; a solid button keeps a border
      in forced colours (screenshots reviewed).
- [x] **Component items**: stronger selected-segment cue (accent edge);
      `Menu` chooses an edge only if the other fits better and re-measures on
      resize (`menu-edge.ts`); the toast's live text is split from its dismiss
      button and danger toasts are capped at three; the Tab-stop walk checks the
      centre and all four corners; a demo whose parent declines `onClose`
      covers the native-close re-open path.
- [x] **Performance**: first card and gallery image priority, one catalogue read
      per request (14 to 10 statements on `/` and `/schools`), the language
      toggle no longer downloads the Arabic webfont (English pages: font bytes
      116 KB to 71 KB). Database: every filter and join column is indexed;
      no migration.
- [ ] **Found, not fixed (not a W9 regression):** any route-level `notFound()`
      (`/schools/no-such-school`, `.../courses/nope`, `/applications/<unknown>`,
      `/admin/claims` for a non-admin) answers 404 with Next's error shell
      (`<html id="__next_error__">`) and no page content in the first response;
      the not-found view is drawn by script. With JavaScript it reads as a designed
      404 (the a11y spec waits for `<main>`); without it the body is blank.
      `/no-such-page` (an address with no route) renders in the first response.
      Investigated in W9: a minimal route that only calls `notFound()` does the
      same, with or without a segment `not-found.tsx`, with the font preload
      removed, and whether or not `generateMetadata` also throws it, so it is not
      this app's pages, metadata or layout preloads; it looks like Next 16.3.6's
      behaviour with this root layout (cookies read in the layout and the
      not-found file). Next step: a minimal app, then a Next issue or an upgrade.
- [ ] **Left, with reasons:** lazy-loading sheets and dialogs (a few KB against
      a 150 KB framework floor, and a fetch at the moment of opening);
      `loading.tsx` skeletons (unchanged: still needs the no-JavaScript-safe
      approach above); the `line-clamp-2` of a school card's summary still
      shortens text under WCAG 1.4.12 text spacing, by design (the full text is on
      the school's page); the home page keeps its six named regions (the e2e and
      unit tests locate the journey, course types, catalogue and destinations by
      region name; `WhySection` is no longer one); `/schools` is a 124 KB
      document (the RSC payload of 20 cards): look at a smaller page size or
      pagination when real data arrives.

Also in W9 after the browser review: the webfonts are `font-display: optional`
(D-0035 item 6 has the numbers and the cost), the announcer is not atomic,
standalone links are 24px at least, the city-card caption has a scrim and wraps,
the how-it-works lead is brighter, compare columns are named by the school, and
the pixel measure of text axe cannot judge runs on the core pages.

Arabic strings to read (dev reference page only, new in W9): the landmark names
"مسار التنقل، نموذج", "التنقل بين الصفحات، نموذج", "مسار التنقل، كتلة من اليمين
لليسار", "التنقل بين الصفحات، كتلة من اليمين لليسار", and the demo dialog that
declines to close ("افتح نافذة ترفض الإغلاق", "هذي النافذة ترفض الإغلاق", its body,
"أغلق مباشرة"). No production string changed.

## W10: final QA

Done in W10 (the last wave of the redesign). Method: a production build on a
seeded database, driven in Chromium as a first-time student (signed out and in),
a parent with a linked child, an agent, school staff and an administrator;
English and Arabic, 390 and 1440 wide (320, 768 and 1024 for overflow), light
and dark; then JavaScript off, reduced motion, a slow connection, a database
that is down, and the unknown-address pages. Every page state walked had one
`h1` and one `main`, no sideways scroll, no console error and the right HTTP
status (the session's walk results counted 72 public and 55 signed-in page
states; those result files are not kept in the repository, so the figure is
UNVERIFIED from the repository alone). Not verified: real devices,
Safari and Firefox (only Chromium is installed here), the live Vercel site (not
reachable from this sandbox), and any Arabic wording (see the last list).

### Fixed in W10

- A school's photograph is only loaded from an address safe to link. The
  card's cover and the gallery's photos went straight from the database to
  `<img src>`. Now every one goes through `safeAssetUrl`, which was tightened in
  the W10 review: it refuses `data:`, `javascript:`, `//host`, any address with
  a tab, newline, other control character or space in it (browsers delete tab
  and newline, so `"/<TAB>/evil.test/x"` is `//evil.test/x`, and Chromium really
  requested it), a path that does not stay on this origin, and an address with a
  user name or password. `safeWebsiteUrl` (the school's website link) refuses
  credentials too, and `SchoolGallery` checks each `src` itself rather than
  trusting its caller. No screen accepts such an address today; this closes it
  before one does. Tests in `school-card-render` and `school-page-render`.
- On a phone the school page's tab strip scrolls sideways to keep the current
  tab in view; scrolling back to the top left it scrolled, with "Overview" cut
  off. It now returns to its start (`AnchorTabsSpy`). E2E added for a phone in
  English and for 320px in Arabic (right to left), each under a second.
- Documentation brought true: `PROJECT_STATE`, `DESIGN_SYSTEM`, `ARCHITECTURE`,
  `TESTING`, `FIGMA_INTEGRATION`, `README`, the `bridge-design` skill and
  `AI_HANDOFF` (each said things the code no longer does: icons, `dir`,
  Arabic coverage, test counts, the apply contract's place, the route list).

### Open, to prioritise

Severity: **High** blocks launch or a family, **Medium** a real gap a visitor
meets, **Low** polish or debt. "Owner" is who should decide or do it.

| Sev    | Page                        | Finding                                                                                                                                                                                                                                                                                                                                                                                                    | Owner                           |
| ------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Medium | `/applications/[id]`        | A **withdrawn** (or rejected) application still draws the whole journey as if live: step 02 reads "In progress", and Confirm accommodation, the flight options and Confirm I have arrived are enabled. `setJourneyStep` checks who may act, not the application's status. Needs a rule (lock the rail when the status is terminal) and a test.                                                             | Yazan (rule), Claude Code       |
| Medium | `/compare`, save            | Saving and comparing need an account: a signed-out visitor who presses Save lands on sign-in, and `/compare` is signed-in only. Whether the reference sites let a visitor compare without an account is UNVERIFIED (the plan only lists compare among Edvoy's features). The shortlist is per user in the database; an anonymous compare would need a cookie-held list. A product decision, not a defect.  | Yazan                           |
| Medium | school, course, application | An unknown school or course address (and an unknown application) answers 404 with Next's error shell and no page content; the designed 404 is drawn by script, so it is blank with JavaScript off. Confirmed again in W10 (`__next_error__` present, empty body). Carried from W9. Next step: a minimal app, then a Next issue or upgrade.                                                                 | Claude Code                     |
| Low    | course                      | At 1440x900 the total and the "Start application" button are below the first screen: the apply card is about 650px tall and starts near the top. A person who types the weeks must scroll to see the price. Consider the total above the accommodation select.                                                                                                                                             | Design (to assign), Claude Code |
| Low    | course                      | With no description (none exists in the data) the left column is one short section beside a tall card at 1024 and wider. Honest, but it reads thin. Needs real course content, not decoration.                                                                                                                                                                                                             | Yazan (content)                 |
| Low    | school, course              | Filters do not carry forward. A card links to `/schools/<slug>` with no query, so "up to 4 weeks" or a level chosen in the finder does not preset the weeks on the course page (it starts at the course's minimum). Choices carry only through sign-in (weeks, accommodation). The plan's principle 6 is met from course to apply, partly from filters to course.                                          | Claude Code, Yazan              |
| Low    | home                        | The guided finder reserves the height of its tallest question, so step 1 leaves an empty block (about 120px on desktop, about 290px on a phone). The reserve stops the buttons moving between questions; a per-step reserve or a two-column option grid on a phone would shrink it.                                                                                                                        | Design (to assign)              |
| Low    | school, course              | The address helpers (`safeAssetUrl`, `safeWebsiteUrl` in `src/components/discovery/school-sections.ts`) do not reject C1 controls (U+0080 to U+009F) or format characters (U+200B and similar), although their comments say "any control character". Resolved in Chromium, every such address stays on the same origin, so this is a comment and test gap, not an exploit. Reject them or fix the wording. | Claude Code                     |
| Low    | school, course              | The same helpers throw a `TypeError` for non-string input (a number, an object, `true`) instead of returning `null`. No caller passes one today.                                                                                                                                                                                                                                                           | Claude Code                     |
| Low    | API                         | Address safety lives in `src/components/`. `/api/v1/schools` returns raw `websiteUrl`, `coverImageUrl` and `images[].url`, and there is no database CHECK and no Content-Security-Policy, so a native client would get unfiltered values. Suspected only: no write path for these fields exists yet. Move the check to `src/server/` and add a CHECK when a write path is built.                           | Claude Code                     |
| Low    | school, course              | Policy notes from the re-review of the address fix, not defects: `http:` addresses and private-range `https:` hosts are accepted by design; a local path such as `/.//evil.test/x.jpg` is accepted as the raw string (safe in an attribute and same-origin in Chromium). Decide whether `http:` should be refused.                                                                                         | Yazan                           |
| Low    | any page after a toast      | A toast raised on one page ("Price changed, check the new total") was still on screen on the next page after navigation (the provider lives in the layout, a toast lasts 6s). Seen once, in the apply flow; clear toasts on route change or leave it.                                                                                                                                                      | Claude Code                     |
| Low    | `/schools`                  | The unfiltered document is 124 KB (the RSC payload of 20 cards) against 29 KB filtered. Carried from W9; look at it when real data arrives.                                                                                                                                                                                                                                                                | Claude Code                     |
| Low    | school, course (no JS)      | Desktop without JavaScript: the weeks field and chips draw and cannot be used; the sign-in link keeps its drawn defaults. Carried from W6.                                                                                                                                                                                                                                                                 | Claude Code                     |
| Low    | school (phone)              | If keyboard focus is left on a tab link in the section strip while the page is scrolled to the top, the strip stays scrolled sideways (first tab cut off) until another tab becomes current: the focus guard in `AnchorTabsSpy` skips the reset and nothing runs when focus leaves. Rare and cosmetic; reset on `focusout`.                                                                                | Claude Code                     |
| Low    | school (staff view)         | A school reading an application sees stage text written to the applicant ("Your application is prepared and sent to the school."). Carried from W7b; needs school-voice strings in both languages.                                                                                                                                                                                                         | Claude Code, native reader      |

Quality of the data, not the code, limits the rest: no photographs, no start
dates, no reviews, no class size, no facilities, no SAR prices (D-0014). Nothing
was invented to hide that.

### Technical debt and next steps

Same severity scale as above.

| Sev    | Page or area                | Item                                                                                                                                                                                                                                                                              | Owner                         |
| ------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| High   | whole site                  | A native Arabic read of the list below, before any real family sees the site.                                                                                                                                                                                                     | Yazan                         |
| Medium | application, compare        | Decide the two product questions above: lock a terminal application, and anonymous compare.                                                                                                                                                                                       | Yazan                         |
| Medium | school, course              | Real content: photographs with permission, course descriptions, start dates. Each is a data-model decision before it is a design.                                                                                                                                                 | Yazan                         |
| Medium | application, dashboard      | Email notifications (the biggest gap in the family loop; "Next, in order" 1 above). Needs an email provider.                                                                                                                                                                      | Yazan (provider), Claude Code |
| Medium | school, course, application | The Next 404 shell issue, then a no-JavaScript-safe loading state (the skeletons exist, unwired).                                                                                                                                                                                 | Claude Code                   |
| Low    | design tokens               | `--bk-space-1`, `-2`, `-3`, `-4`, `-6`, `-8` and `-12` are declared in `globals.css` and read nowhere (no utility, no `var()`); components use Tailwind's spacing scale, which holds the same values. Delete them or start using them; the design system says so.                 | Claude Code                   |
| Low    | `public/seed`               | Four `placeholder-*.svg` files are loaded by no page since migration 0008. Two integration tests (`schema-constraints`, `seed-placeholder-cleanup`) use their paths as strings in inserted rows, not as files; delete the SVGs and keep the strings if the folder is wanted gone. | Claude Code                   |
| Low    | tests                       | `w7a-no-legacy-aliases.test.ts` and `no-legacy-token-aliases.test.ts` overlap on the alias scan; the W7a file also scans for raw colours and physical left/right. Merge them when next touched.                                                                                   | Claude Code                   |
| Low    | tooling                     | `pnpm dlx depcheck` flags the two `@fontsource` packages as unused: a false positive, `globals.css` reads their files by path. Nothing to do.                                                                                                                                     | none                          |
| Low    | database                    | `CHECK` on `courses.price_unit` and on `applications.quoted_total_minor`, deferred from W6 (see the W6 notes above). Migration 0008 is a data migration that nulls placeholder covers; nothing to do, but it is why a very old database changes on deploy.                        | Claude Code                   |
| Low    | `PageSkeleton`              | `PageSkeleton` and `ResultsSkeleton` have no importer outside tests (on purpose, see the loading-state notes above).                                                                                                                                                              | Claude Code                   |

### Arabic strings still waiting for a native reader

No string was added in W10. Strings nobody native has read, by wave. The wave
sections above hold the full lists for W4 to W9; the lists for W0, W1 and W3
lived only in the wave reports, so they are copied here.

- **W0 dev reference page and primitives:** the register (Gulf colloquial:
  "تلقى", "تشيل", "بس", "ما فيه ... للحين"), "معلومة" and "عادي" as badge words,
  "ما انحفظ" for a failed save against a more formal "تعذّر الحفظ", the step
  word "الوصول", and the primitives' own Arabic (Toast "إغلاق", ErrorState,
  Pagination "التنقل بين الصفحات"), which was not re-voiced.
- **W1 shell:** "ما لقينا هالصفحة" (404 title), "ارجع للصفحة الرئيسية".
- **W3 home and finder:** "وين تبي تدرس الإنجليزي؟", "ساعدني أختار", "خيارات
  تناسبك في 30 ثانية", the finder lead ("أربعة أسئلة سريعة ..."), the no-script
  line, the step labels ("الهدف، الدولة، الميزانية، المدة"), "وش تبي تدرس؟",
  "للحين ما قررت", "كم ميزانيتك للأسبوع؟", the budget hint, "أعلى مبلغ في
  الأسبوع", "اكتب رقم صحيح، مثل 300، أو خلّه فاضي.", "كم مدة الدراسة اللي
  تبيها؟", the four lengths, "اعرض المعاهد المناسبة" (now "اعرض المعاهد"), the
  explorer's count phrases and "تبدأ من".
- **W4** `/schools`: see "W4, follow-ups" above (level names, the empty-state
  suggestion, toasts, "حصص أسبوعيًا", the validation messages).
- **W5** school page, **W6** course page and quote (two rounds), **W7a**
  compare, how it works, auth and consent, **W7b** dashboard and application,
  **W8** "شوف المعهد" and the three toasts, **W9** the dev page's landmark
  names: the lists are under their headings above.
- **Administrator sign-in (D-0052, 2026-10-17)**, every Arabic string in
  `src/components/admin/auth/admin-auth-copy.ts` (`ar`): the sign-in page and its
  lead ("دخول المشرفين"), the code step, the authenticator setup steps and key
  note ("نزّل تطبيق مصادقة ... واختر النوع المرتبط بالوقت"), the recovery-code
  page and warning ("رموز الاسترداد", "اطبعها أو احفظها في مدير كلمات مرور"), the
  bootstrap page ("إنشاء أول مشرف", "رمز الإعداد"), and every error. Also in
  `PUBLIC_SIGN_IN_REFUSALS` (the two messages the public form shows: "المشرفون
  يسجّلون دخولهم من صفحة مستقلة." and "حسابات الوكالات متوقفة حالياً. تواصل مع
  الدعم لمعرفة المزيد."), and the changed `auth-copy.ts` line "ولي الأمر ما يتربط
  بحساب الطالب إلا إذا وافق الطالب." (the agency was removed from it). Terms to
  check: "مصادقة" for authenticator/two-step, "رمز الاسترداد", "مشرف".
- **Administrator sign-in, review batch (2026-10-17).** New in `admin-auth-copy.ts`
  (`ar`): the enrolment-code screen ("اكتب رمز التسجيل", "رمز التسجيل"), the wait
  messages ("رموز خاطئة كثيرة. انتظر قرابة 10 دقائق", "محاولات دخول كثيرة. انتظر
  قرابة 15 دقيقة"), "هذا الرمز انستخدم للتو. انتظر لين يظهر التطبيق رمز جديد.",
  the post-setup notice, "ما قدرنا ننسخ. حدّد الرموز وانسخها بيدك.", the neutral
  "دخول المشرفين غير متاح حالياً. تواصل مع صاحب الموقع." and the bootstrap token
  hint. Also reworded for the agency pause: `how-it-works-copy.ts`,
  `school-copy.ts` (`otherRole`) and the privacy notice and terms in
  `legal-copy.ts` (**the privacy-notice and terms wording needs the owner's legal
  confirmation, and perhaps a `LEGAL_VERSION` bump**). Changed now:
  "حسابات الوكالات موقوفة مؤقتاً" (was "متوقفة") and "تطبيق لإدارة كلمات المرور"
  (was "مدير كلمات مرور"). **Reviewer's notes, still to decide with a native
  reader:** Gulf-dialect and Modern Standard mixing in the register copy;
  "ما نقدر نقرأ مصادقة هذا الحساب" (a literal rendering, now removed from visitor
  copy but check any like it); "تابع", "نزّل تطبيق" and "نجهّز مفتاحك…" (register);
  terminology drift between "دخول المشرفين", "سجّل الدخول" and "تسجيل الدخول"; and
  the setup-key wording ("أدخل المفتاح يدوياً", "النوع المرتبط بالوقت") must match
  what Arabic-locale authenticator apps actually show.
- **Administrator sign-in, third UI review (2026-10-19): new or changed Arabic,
  PROPOSED, NOT APPROVED, for the native read** (plain Modern Standard, not dialect;
  the other admin strings were left in their existing register on purpose, for the
  separate Arabic-voice pass). New in `admin-auth-copy.ts` (`ar`):
  `enrolmentCodeBootstrap` "تنشئ أول مشرف؟ لا تحتاج إلى رمز. ارجع إلى صفحة الإعداد واكتب
  البيانات نفسها من جديد.", its link "افتح صفحة الإعداد", `bootstrapStepTitle` "أكمل إعداد
  أول مشرف", `errors.too_many_bootstrap` "محاولات كثيرة لإنشاء أول مشرف. انتظر حتى ساعة
  وحاول مرة أخرى.", and `recoveryList` "رموز الاسترداد، وعددها {count}". Changed:
  `enrolmentCodeLead` (now says the code lasts 24 hours and works until setup is
  finished: "... تستمر صلاحيته 24 ساعة ويبقى صالحاً حتى تنتهي من الإعداد ..."),
  `errors.enrolment_code_invalid` (adds the pointer to the setup page), and
  `enrolLead` (the invented "ياخذ دقيقتين تقريباً" was removed).
- **Accepted, not changed (third UI review):** the left-to-right inputs (email, codes,
  key) are left-aligned on Arabic pages, on purpose, so an address and a code read in
  one direction (finding 9). The `rtl:text-end` on the public sign-in email field is
  correct text alignment (finding 11). The public `claimNote` wording is recorded
  separately by the coordinator.
- **Administrator sign-in, second UI review: terms a reviewer judged unnatural or
  risky for a Gulf audience (notes only; no native read has been done and nothing
  below was changed on a guess).**
  1. "رمز التسجيل" (enrolment code): "تسجيل" reads as sign-up or sign-in and collides
     with "تسجيل الدخول". Suggested: "رمز التفعيل".
  2. Three near-identical terms for three different codes: "رمز الإعداد" (setup
     token), "رمز التسجيل" (enrolment code), "رمز المصادقة" (authenticator code).
     They should be distinct and not overlap.
  3. "صاحب الموقع" (site owner) in two error messages and the bootstrap token hint
     reads as a person, not an organisation. Suggested: "مسؤول الموقع" or the support
     team.
  4. "الخاص ببريدج نولدج" is a calque of "specific to"; more natural: "الرمز اللي
     لبريدج نولدج".
  5. "اللي انعطاك" and "هذا الرمز انستخدم للتو" are strongly colloquial and mixed with
     Modern Standard elsewhere ("موقوفة مؤقتاً"). Suggested: "استُخدم للتو" or
     "مستخدم قبل شوي".
  6. "انتظر لين يظهر..." ("لين" = until) is regional (Najdi/Kuwaiti).
  7. "قرابة 15 دقيقة" / "قرابة 10 دقائق": "قرابة" is formal; "حوالي" is more natural.
  8. "مفتاحك" for "your key" could be read as a physical key. Suggested: "المفتاح
     السري".
  9. "لحظات..." for "Working..." is fine as a button label (no change proposed).
  10. "ياخذ دقيقتين تقريباً" mixes colloquial spelling with "تقريباً".
  11. Three phrasings for one action: "دخول المشرفين" (title), "سجّل الدخول"
      (button), "تسجيل الدخول" (public flows).
  12. The legal copy is formal Modern Standard while the product copy is Gulf
      dialect, so a visitor moves between registers.
- **Wave 3 proposals (2026-10-19): proposed, not yet applied.** Every
  string-level change the style guide and glossary imply, as topics for the
  native read. Nothing in `src/` was changed; each topic lists its rows in
  `docs/ARABIC_INVENTORY.md` (Tables A and B). Order of decision: the voice
  first, because it decides about 340 strings.
  1. **The voice**: from the Gulf and Najdi colloquial of D-0019 to "white
     Saudi" (plain standard Arabic, no regional word). The `register` and
     `dialect` rows in Table A (about 570 occurrences) follow from this.
  2. **The future marker** «سـ» in place of «بيـ», «بتـ», «راح».
  3. **"You"**: masculine singular imperative, no gendered participle
     («متأكد», «جاهز تبدأ؟», «مسجّل الدخول», «مسافر من», «أنا الطالب»);
     «ابنك أو ابنتك» for a child.
  4. **Agent, advisor, counsellor** (G-01 to G-04): «مستشار تعليمي» for the
     person, «وكيل ذكاء اصطناعي» for the AI agent, «المساعد الذكي» for the
     public AI helper (today «المستشار»).
  5. **Journey vs flight** (G-05, G-06): «مسار الطلب» and «الرحلة الجوية»;
     one set of stage labels across `journey-labels.ts`,
     `journey-stage-copy.ts` and `student-care.ts` (which also says «مدرسة»).
  6. **Claim** (G-07): «مطالبات المعاهد» becomes «طلب إدارة صفحة المعهد».
  7. **Offers and enrolment** (G-08 to G-11): «قدّم قبول مشروط» becomes «أصدر
     عرض قبول مشروط»; «منتظم» and «مسجّل» become «ملتحق»; «المتقدّم» becomes
     «مقدّم الطلب».
  8. **Approve vs accredit vs verified** (G-30 to G-32): «اعتماد» stays for
     accreditation only; staff decisions become «موافقة»; «موثّق» only for a
     named person's verification of a knowledge article.
  9. **The brand** in Arabic script everywhere, including the page `<title>`
     suffix (today "Bridge Knowledge" in four Arabic strings and on every
     page).
  10. **Counts** through `arabicCount()` (16 strings), and the nouns it still
      lacks («سنة», «سؤال», «موافقة», «وكيل», «تنفيذ», «مرة», «خيار سكن»).
  11. **Spelling and punctuation**: one tanween («مؤقتًا»), «» for quotes, no
      dashes; Western digits only (already true).
  12. **One unit-label family** («في الأسبوع», «للدورة», «في الليلة»; compact
      «/ أسبوع»), one start-date wording («تاريخ البدء»).
  13. **Admin codes and roles** (G-38 to G-40): «رمز التسجيل» becomes «رمز
      التفعيل»; «صاحب الموقع» becomes «مشرف». This extends the eight notes of
      the second UI review above.
  14. **Loanwords** (G-45, G-46, G-48): «الفلاتر», «الكتالوج», «الكوكيز»
      («ملفات تعريف الارتباط»), «الإيميل» → «البريد الإلكتروني»; and whether
      the CLDR currency symbols `UK£` and `AU$` stay Latin.
  15. **Hijazi and Najdi in one sentence**: the agents-page lead («وش يسوي
      الحين، وايش يحتاج شخص»); the one Levantine or Egyptian word each in
      `privacy-copy.ts` («ولسه»), `advisor-copy.ts` («برضو») and
      `journey-copy.ts` («إيه، كمّل»); «مطفي», «انعطاك» and the «ان-» passives.
  16. **English inside Arabic pages outside any Arabic string** (Table B19):
      the `%s · Bridge Knowledge` title template, "UTC" on the admissions
      page, and the unwrapped English place-name fallbacks.
  17. **Legal, privacy, terms, cookies, visa, payment and complaint strings**
      (Table C): the lawyer reads them first; meaning must not change.
      Includes «عندنا», «تقدر», «مؤقتاً» and «شغالًا» in the legal text.
- **Wave 3 step 4 (2026-10-20): strings changed, all proposed Arabic, not approved.**
  239 strings in 35 files, from the independent review's unambiguous class-1 rows.
  By kind (a string can be in two): glossary term, meaning or grammar 126; region-only word 74;
  spelling, hamza or tanween 38; raw count 16 (now through `arabicCount()`); gendered 8;
  English leftover 5. Native reader: read these first, by area.
  1. Counts: ages («سنوات»), the decimal-places message («بحد أقصى خانتين عشريتين»), the
     advisor's school and week counts, the agents page, accommodation counts, the runtime
     screen, the complaints age in days.
  2. Terms: «طلبات إدارة صفحات المعاهد», «عرض قبول مشروط» (given by the school), «ملتحق»,
     «مقدّم الطلب», «مسار الطلب» and «الرحلة الجوية», «المستشار التعليمي», «المساعد الذكي»,
     «موافقة» for a staff approval, «مشرف», «رمز التفعيل», «عرض القبول» as the stage name, and
     one set of stage names in `student-care.ts`.
  3. Gender: the role picker («حساب طالب», «حساب ولي أمر», «حساب مستشار تعليمي أو وكالة»,
     «حساب معهد»), «تم تسجيل دخولك بحساب ...», «ابدأ الآن», «هل تريد سحب الطلب؟», «السفر من»,
     «لم أحدد بعد», «أحد الوالدين أو ولي الأمر».
  4. The sales-advisor agent: «يسأل الطلاب عن أهدافهم ويعرض عليهم معاهد ودورات من الكتالوج»
     (it no longer says it recommends), and «وكيل إرشادات التأشيرة».
  5. Region-only words replaced in the strings above, and «ولسه» and the other four named
     words left alone in legal and privacy text (lawyer).
  6. Spelling: «مؤقتًا», «جارٍ», «كافٍ», «ملغى», «لا شيء», «يأخذ», «أنشئ حسابًا»; «مرحبًا».
     Still waiting, not changed: 177 strings with a Najdi or Gulf region word
     (`tests/unit/data/arabic-known-violations.ts`), and 303 occurrences of a Gulf-white REVIEW
     word (`docs/ARABIC_INVENTORY.md`, Table D), which the native reader may keep.
- **Seed data, never reviewed:** the Arabic names of the seed's countries and
  cities in `scripts/seed-catalogue.ts` (for example "سليمة" for Sliema; the
  common spelling may be "سليما"). These are development data and will be
  replaced with the real catalogue.
- **Visitor-facing fixes, `daily/ux-polish-1` (2026-12-06), new Arabic for the
  native read** (both written for the "white Saudi" voice; both use glossary
  G-45 «الفلاتر», which is still "needs native read"): the sign-in context line
  shown when the visitor came from the saved-schools page, "سجّل دخولك لعرض
  المعاهد المحفوظة ومقارنتها." (`src/app/login/login-copy.ts`), and the hint
  under the sort control while no currency is chosen, "الترتيب حسب السعر يحتاج
  عملة. اختر عملة من «الفلاتر»." (`results.sortNeedsCurrencyHint` in
  `src/components/discovery/search-copy.ts`).
- School-written text (names, descriptions) and the notes on an application are
  shown in the language they were written in; that is by design.

## Independent reviews of the agent work (2026-10-13)

Read-only reviewers that did not write the code. A review is evidence, not an
approval: it does not replace the human or fresh-session review that
`AGENTS.md` section 13 requires before a merge.

### Access control (`authz-reviewer`, read the code, ran nothing)

No path found from a non-administrator to any admin data or action, from model
output to a price, a send or arbitrary SQL, or to another person's data. Eleven
findings; each was checked against the code before acting.

| #   | Severity | Finding                                                                                                                                       | What was done                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Medium   | Marketing approval could pass the copy check on one text and approve another edited in between                                                | **Fixed.** The approving UPDATE also requires the title and body that were checked. Integration test holds a row lock to force the interleaving; removing the fix makes it fail                                                                                                                                                                                                                                                                                                                                                                           |
| 2   | Low      | "Approved copy cannot be edited" was only enforced in the service                                                                             | **Fixed.** Migration 0021 adds a trigger that refuses title or body changes once a draft is not a draft. Test added                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 3   | Low      | Care-task scan could close live tasks when more than 1,000 steps were stalled (absence from a capped list taken as proof)                     | **Fixed.** The auto-close step is skipped when the list was cut short. Test with a cap of 1; removing the guard makes it fail                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 4   | Low      | Public `/api/v1/visa/answer` writes an execution and event rows per request (up to ~86k a day); the global cap can be used to lock out others | **Open, risk accepted for now.** Already limited per client address (30 per 10 min, canonical address key) with a 600 per 10 min global cap as the fallback, so one visitor cannot exhaust it; many addresses together can, for up to 10 minutes, and at most ~86k rows a day are written. The owner delegated this call (2026-10-15, "do everything yourself"); the recommendation taken is to accept it until public launch and then give the public route no per-request execution rows or add retention the app role may run. Re-decide before launch |
| 5   | Low      | Retrying a failed job whose schedule already queued a fresh one hit the unique index and surfaced a raw database error                        | **Fixed.** Now a 409 conflict. Test added                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 6   | Info     | Price apply compares price values only (A→B→A), and an approval never expires                                                                 | **Open**, recorded. A stamp on the course or an approval expiry would close it                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 7   | Info     | The runtime's system actor gets 401, not 403, on admin-only methods                                                                           | **No change.** It is refused; the system actor is not a person                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 8   | Info     | Blocker numbering would repeat `BLK-1000` (text ordering)                                                                                     | **Fixed.** Orders by key length first. Test added                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 9   | Info     | The public visa response includes an internal `executionId`                                                                                   | **Open**, harmless without admin access; the support endpoint does the same                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 10  | Info     | A job timeout does not stop its handler, so a retry could overlap                                                                             | **Open.** Harmless today (every handler is an idempotent scan); matters for any future handler that is not                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 11  | Info     | The blocker list has no row limit                                                                                                             | **Open**, admin only and a small table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Caveat: the reviewer made no HTTP calls and reproduced no race. The fixes above
have their own tests, run against a real Postgres.

### Arabic, RTL and accessibility (`rtl-a11y-reviewer`, real browser)

Eighteen findings on `/visa`, `/admin/marketing`, `/admin/student-care`,
`/admin/pricing`, `/admin/runtime` and `/admin/blockers`, English and Arabic,
phone and desktop. Each was checked against the code before acting. The
numbers are the reviewer's.

**Fixed in this branch**

- **#1 (high): the marketing copy check let the claims it advertises blocking
  through.** "Visa approved in 14 days", Arabic visa promises ("نحصل لك على
  التأشيرة"), Arabic verification claims, pressure and social proof all passed.
  The rules are widened for English and Arabic, and Arabic text is folded
  (diacritics, hamza, alif-maqsura) before matching. The reviewer's examples are
  unit tests. **The check is still keyword matching** and a rewording passes;
  the page now says so and tells staff to read every draft.
- **#5, #11: Arabic copy.** The generated announcement now counts courses with
  correct Arabic grammar (`arabicCount`), spells the brand "بريدج نولدج" as the
  site does (it had "نوليدج" in three places), and says "المعهد" for a school.
- **#10: the visa notice said "linked below" when no source was shown.** An
  answer without a source now carries a notice that does not point at one.
- **#9: `parseMajorToMinor` read the decimal comma in "1250,50" as 125,050**
  (a 100x error). A comma is now accepted only as a thousands separator.
- **#2: the stat strip's dividers** used a reversed divider in RTL that
  Tailwind v4's logical borders do not need, and no divider colour.
- **#3: the blockers page** mixed English data into Arabic text with no
  isolation; the data is now wrapped in `<bdi>` and the list joins with "،".
- **#4: marketing drafts** are shown with their own `lang` and `dir`, not the
  page's.
- **#6, #8: confirmations vanished.** After a care task, price proposal or draft
  reached a final state its buttons (and the message) were removed. They now
  keep a persistent status message and focus moves to it; opening the draft
  editor focuses its title. On the care page's "Open" filter the card still
  leaves the list on refresh, because it no longer matches the filter.
- **#7: "You have not sent any requests"** stayed after a request was sent;
  the page refreshes.
- **#12, #13, #15 (the cheap parts):** the visa "Ask our team" link has a 44 px
  target, the visa answer region no longer has `aria-live` on a wrapper that is
  also focused, and free-text fields use `dir="auto"`.

**Not fixed, on purpose or not yet**

- **#14 (fixed, 2026-10-15)**: the advisor's repeated "View this school" links
  now carry the school's name in their accessible name ("View this school: Oak
  School", visible words first). Unit test in both languages and an e2e check
  that every name is distinct.
- **#16**: "pause all" has no confirmation. Not changed: pausing is reversible
  and stops work rather than starting it, but a confirmation is a reasonable
  ask for an owner to decide.
- **#17 (fixed, 2026-10-15)**: the agents page now has a Pause updates / Resume
  updates button (WCAG 2.2.2). While paused it makes no request and says so.
  The e2e test jumps a fake clock past four poll intervals and checks no request
  was made; it fails if pausing is made a no-op.
- **#18**: the admin tab row wraps at some widths.
- **Arabic register and native read.** The Arabic is not read by a native
  speaker (BLK-013). Wording consistency between pages is unreviewed.

**Caveats.** The reviewer used screenshots and scripts, not a screen reader, and
tested Chromium only (no Firefox or Safari). Its probing left rows in the local
test database `bk_care_test` (probe drafts, one price proposal, support cases,
two accounts); nothing was run against production.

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

## Known intermittent failures in the full browser run

On the integration branch's final commit, 3 full `pnpm test:e2e` runs gave 2 runs with exactly one
failing accessibility sweep each and 1 clean run. The two failures were different tests
(`a11y.spec.ts` "a course page, and its apply sheet open [en]": a hidden breadcrumb separator measured
at 1.00:1 contrast in dark mode; and "an application, as the student [en]": axe found no `<title>`),
both in the first minutes of the run. Neither reproduced alone: 16/16 and 16/16 repeats, and the whole
`a11y.spec.ts` file passed 3 cold-server runs (192 tests). Earlier full runs on the same branch
before the access-gate commits were clean (2 of 2). Cause not found; the working guess is a
page not finished streaming when the sweep reads it, under the load of the first minutes of a full
run (unproven). If it recurs, wait for the page's main heading/title before the sweep rather than
retrying.

## Known limits from the fresh review of the integration branch (head 76cb748)

Recorded, not fixed in code. Numbers are the reviewer's finding numbers (relayed by the prompt writer).

- **5. One administrator can propose, approve and apply a price change.** Accepted for the
  one-administrator MVP by the owner (24 Oct, REPORTED): D-0062. Trigger: add the second-person
  rule in the database and service when a second administrator exists.
- **9. `/api/v1/health` is behind the access gate in Production.** With the gate on, the health
  route answers like every other path (401 without the code, 503 if the code is missing), so a
  simple uptime monitor sees a failure. A monitor must send the access code (HTTP Basic, any
  username) or the gate must exempt one path; exempting a path is a decision for the owner.
  The only path exempt today is the worker tick (which has its own bearer secret).
- **11. The rate-limit key trusts `x-real-ip` / `x-forwarded-for`.** Fine on Vercel, which sets
  them; spoofable behind a different proxy. Condition: if the site is ever served behind another
  proxy or CDN, the client address must come from that proxy's own trusted header.
- **13. A contact approval can be orphaned under concurrency** (PLAUSIBLE, noise only): an
  approved contact can be left under a failed parent task. Matches the medium point from the
  earlier org-layer review. Fix only if cheap; nothing is sent or exposed by it.
- **12. The access gate has no lockout.** HTTP Basic with a shared code is not rate limited by
  the gate. Use a long random code (the checklist makes 24 characters). Rotate it by changing
  `SITE_ACCESS_CODE` and redeploying.
- **14. `AGENCY_SIGN_IN_ENABLED` is a code constant, not an environment variable**
  (`src/server/domain/agency-access.ts`). Turning agency sign-in back on is a code change and a
  deploy. The #42 description said otherwise and is corrected.
- **10. A paused agency account with the correct password gets a distinct message** ("Agency
  accounts are paused"), where a wrong password gets the generic one. **Accepted by the owner
  (24-25 Oct, answered directly in this session): keep the helpful message (D-0052).** It lets
  someone confirm a correct email and password pair for a paused agency account; there are no
  agency accounts today. Trigger to revisit: agency accounts exist, or `AGENCY_SIGN_IN_ENABLED`
  is turned on. The alternative (answer like a wrong password plus a static line on the form)
  is described in the review and is a small change.
- **L5. `claimNext` mixes the database clock and the Node clock.** With no time named it compares
  `run_at` with the database's `now()`; the rest of the queue (leases, retries) uses the Node
  clock. Revisit if workers ever run on a different host from the database.

## Agent Race Track (D-0063)

- [ ] **Arabic native read** of `src/components/admin/agents/track/track-copy.ts` (the track's title,
      state names, Demo banner, summary line and panel labels). Written in the house style; nobody
      has read it as a native speaker.
- [ ] Real use on a Preview: watch a car actually drive, pause, go to the pit and finish by running
      the advisor once with `AI_AGENTS_ENABLED=true`. The Demo shows the idea; real motion needs a
      real run. Not yet seen on a screen.
- [ ] If a blocker is ever linked to an agent in the data, map it to the red flag (today the red
      flag means "paused by an administrator").

## Awaiting native Arabic read — design-v2 merge fixes

- [ ] **Arabic native read** of two Control Room strings reworded on `claude/design-v2` so they
      pass the Wave 3 style rules (Najdi-only words replaced by neutral wording, variable names
      isolated): `src/components/admin/agents/agents-copy.ts` (the "none" state `body`, the
      planned-registry sentence ending in `AI_AGENTS_ENABLED`) and
      `src/components/admin/runtime/runtime-copy.ts` (the daily token limit note,
      `GEMINI_DAILY_TOKEN_LIMIT`).
- [ ] **Arabic native read** of the Agent Race Track strings reworded the same way in
      `src/components/admin/agents/track/track-copy.ts` (`lead`, the demo notice, `noneReported`,
      `driving`, `finish`, `carLabel`).
- [ ] **Arabic native read** of the school page v2 copy in
      `src/components/discovery/school-extra-copy.ts` (requirements, accreditation, the city,
      questions, related schools), of `src/components/photo-credits/credits-copy.ts`, the footer
      label «حقوق الصور», and the Arabic alt text and credit line of the 15 city photos
      (`src/lib/city-photos.ts`, `src/components/ui/city-card.tsx`).
- [ ] **Arabic native read** of the journey strings added on design-v2: the six steps in
      `src/components/how-it-works/journey-steps-copy.ts` and the progress track and
      "what happens next" lines in `src/components/application/progress-copy.ts`.
- [ ] **Arabic native read** of the "أسعار واضحة" line on the homepage
      (`src/components/home/home-copy.ts`, the second `why` item), reworded so it no longer
      promises "no estimate": «كل سعر معروض بالعملة التي يحاسب بها المعهد فعلًا، بدون تحويل. وحين
      يتغيّر سعر الدورة بحسب الموسم، يُعرض بوصفه سعرًا تقديريًا.» Written in plain Modern Standard
      (the rest of the file is Gulf-leaning, so the register differs); «الموسم» is a new word, and
      «تقديري» is the label `PriceLine` already shows. Nobody native has read it. The Arabic of
      the FAQ answer in `how-it-works-copy.ts` («وما نحوّل أي مبلغ») lost its «ولا نقدّر» clause in
      the same change; read that too.
- [ ] **Follow-up: label accommodation estimates.** 30 catalogue rows are imported with
      `priceVariesBySeason` and stored as price basis `estimate`: 8 courses and 22 accommodation
      rows. Only course prices show the estimate label (`PriceLine`). Accommodation prices do not:
      `AccommodationList.tsx` (the accommodation card), `SchoolDetailHeader.tsx` and
      `SavedSchools.tsx` render a bare `PriceTag`. The homepage and how-it-works copy were narrowed
      to courses until that is done.
