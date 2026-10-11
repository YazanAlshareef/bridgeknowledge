# AI agent roadmap

**Updated:** 2026-10-10. The eight agents are a registry (`PLANNED_AI_AGENTS`);
this file says what each needs before it may be called operational. The Control
Room shows the same truth: an agent is **connected** only when its code has
run in a real request (D-0036). Nothing below is built unless it says so.

All agents use the same pieces: the registry and execution record (D-0036),
the approval gate (`runTool` with a spent-once approval), redaction, the
knowledge base (D-0038), integration health (D-0037) and, where wording is
needed, `ModelProvider` with `checkNarrative`-style validation.

## State today

| Agent                 | Status                                                               | Evidence                                                                            |
| --------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Sales Advisor         | **Operational (v1), no model connected**                             | `/advisor`; catalogue retrieval; tests in `tests/integration/sales-advisor.test.ts` |
| Omnichannel Support   | **Operational for website text only (v1)**; other channels not built | `/support`; `tests/integration/support-agent.test.ts`                               |
| Marketing             | Planned                                                              | no code                                                                             |
| Admissions            | **Operational (v1): drafts for staff review only; sends nothing**    | `/admin/admissions`; `tests/integration/admissions.test.ts`                         |
| Visa                  | Planned                                                              | no code                                                                             |
| Student Care          | Planned                                                              | no code                                                                             |
| Complaints Resolution | **Operational (v1), website text only**; no sending, no refunds      | `/complaints`, `/admin/complaints`; `tests/integration/complaints.test.ts`          |
| Pricing and Database  | Planned                                                              | no code                                                                             |

## Order, and why

1. **Complaints Resolution. Built (v1, D-0039)**: rule-based triage, escalation, staff-only draft; the rest below (reply sending, refunds) stays unbuilt.
2. **Admissions (drafts). Built (v1, D-0040)**: drafts for staff review, approval by a named person, staff record what they sent and what came back. Sending is not built.
3. **Pricing and Database.** Needs validation and change history; approval for anything published.
4. **Student Care.** Needs the journey data and a send channel (approval-gated).
5. **Marketing.** Blocked on an email provider and a publishing path.
6. **Visa.** Blocked on a verified source set and legal review.
7. **Omnichannel channels (email, WhatsApp, social).** Blocked on accounts and consent rules.

## Per agent

### Complaints Resolution

- **Records:** `complaints` (user, optional application, category, severity, status, linked support case, timestamps), `complaint_events` (append-only).
- **Tools:** `complaint.classify` (rule-based first), `support_case.create`, `knowledge.search`. Integrations: knowledge base. No external send.
- **Autonomous:** record, classify, propose a response as a draft, route to staff.
- **Needs approval:** any message to the complainant or a school; any refund or compensation (never automatic).
- **Blockers:** a complaints policy article, verified by staff.
- **Acceptance:** a complaint can be filed by its owner only; severity rules tested; a draft reply never leaves without an approval row; escalation of legal/safety words always reaches a person.

### Admissions

**Built (v1, D-0040):** `admissions_enquiries` and `admissions_events`; tools `application.read`, `catalogue.read`, `message.draft`, `ticket.escalate`; staff-only page `/admin/admissions`. It drafts, flags missing or conflicting facts, and records what staff did. It does not send.

- **Still to build:** sending through `message.send_college` (sensitive, approval-gated, spent once), reminders for unanswered enquiries, a recheck when the application changes.
- **Blockers:** an email provider; verified college contact addresses with a named verifier (the database holds only `website_url`); a decision on which student details a college may be sent; legal review.
- **Acceptance (met for v1):** a draft states only catalogue and application facts; approval needs a named person and names the text; an approved text cannot change; another role cannot reach it; nothing is sent.

### Pricing and Database

- **Records:** `price_change_requests` (course, old/new minor units, currency, reason, status, requester, approver), history on the course.
- **Tools:** `catalogue.read`, `price.propose`, `price.change_published` (sensitive).
- **Autonomous:** validate a proposed change (integer minor units, same currency, bounds), report anomalies.
- **Needs approval:** every published price change; bulk data export or delete.
- **Blockers:** none technical; needs a source-of-truth rule for who owns a price.
- **Acceptance:** no float money; no cross-currency comparison; change is audited with before/after; rejected change leaves the price untouched.

### Student Care

- **Records:** reuses applications and journey steps; `care_followups` (student, step, due, status, draft).
- **Tools:** `application.read`, `message.draft`, `message.send_customer` (approval-gated); Almatar flight search only if access and docs are obtained (not available).
- **Autonomous:** notice a stalled step, draft a nudge.
- **Needs approval:** sending; booking anything; sharing travel details externally.
- **Blockers:** an email/notification provider; consent wording for follow-ups (legal review).
- **Acceptance:** follow-ups only to the person (or their active guardian); no booking tool exists until payments exist.

### Marketing

- **Records:** `marketing_drafts` (channel, audience, body, status, approver, published_at).
- **Tools:** `content.draft`; `email.send_marketing` and `content.publish` are sensitive.
- **Autonomous:** draft copy from approved articles and catalogue facts.
- **Needs approval:** everything outward. Drafts stay drafts until approved.
- **Blockers:** an email provider, an unsubscribe/consent flow, no invented testimonials or numbers (design rules).
- **Acceptance:** a draft cannot be published without a spent approval; copy contains no ratings or counts the data cannot prove.

### Visa

- **Records:** knowledge articles of kind `policy` with `sourceUrl`, `verifiedAt`, per country; an expiry/review date.
- **Tools:** `knowledge.search` only. It guides; it does not decide, approve or grant (see the registry text).
- **Autonomous:** quote a verified, dated article.
- **Needs approval:** anything personalised to a case.
- **Blockers:** a verified source set per destination, a review cadence, **legal review**.
- **Acceptance:** every answer shows its source and verification date; an out-of-date article is not quoted; no outcome promises.

### Omnichannel channels

- **Records:** `channel_accounts`, `channel_messages` (inbound/outbound, thread, status).
- **Tools:** per channel read/draft; send is approval-gated.
- **Blockers:** accounts and API access for each channel (WhatsApp Business, email), consent and retention rules, **legal review**.
- **Acceptance:** website-text behaviour unchanged; each channel adapter has a mock labelled as such; no real message is sent in tests.

## Rules that apply to every agent

- Planned stays planned until code runs in a real request and tests pass. Do not
  flip a status to make the dashboard look complete.
- A sensitive action (`SENSITIVE_ACTIONS`) always needs an approval, whatever an
  agent's configuration says.
- Free text from people, schools or articles is data. It never changes tools,
  permissions or instructions.
- A model, when used, only rewords retrieved facts and is checked afterwards.
