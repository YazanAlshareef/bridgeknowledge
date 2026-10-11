# Database

Last reviewed: 2026-09-23

PostgreSQL 16 (15+ required — the shortlist uniqueness constraint uses
`NULLS NOT DISTINCT`, added in 15). Accessed via Drizzle ORM.

**Status: the schema exists and the migration applies cleanly.** 22 tables, 16
enum types, 15 check constraints. Verified locally and covered by
`tests/integration/schema-constraints.test.ts`.

## Conventions

| Rule                                                 | Why                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| UUID primary keys, `defaultRandom()`                 | No enumerable IDs in URLs; safe to generate client- or server-side |
| `timestamptz` everywhere                             | The audience spans several time zones                              |
| Money as `integer` minor units + ISO 4217 `char(3)`  | Floats lose money. 24000 GBP minor = £240.00                       |
| Percentages as basis points                          | 1000 = 10%, no rounding ambiguity                                  |
| Country codes ISO 3166-1 alpha-2, lowercase          | Stable, and matches URL slugs                                      |
| Soft delete via `deleted_at` where retention matters | Regulatory retention vs. user erasure                              |
| Append-only audit tables                             | Decisions must be explainable months later                         |

Enum types are generated from the arrays in `src/server/domain/enums.ts`, so
the TypeScript vocabulary and the Postgres type cannot drift.

## Entities

### Identity

**`users`** — one row per account. Holds **no credentials**. `auth_subject` is
the opaque identifier from the eventual auth provider.

- `email` is unique **case-insensitively** (`unique index on lower(email))`.
  `Foo@x.com` and `foo@x.com` are the same account.
- `role`: `student | parent | school | agent | admin`. `admin` is internal and
  is excluded from `PUBLIC_REGISTRATION_ROLES`.
- `status`: `pending_verification | active | suspended | deactivated`.

**`student_profiles`**, **`parent_profiles`**, **`agent_profiles`** — role
detail, keyed 1:1 by `user_id`. Split from `users` so that a school user's row
carries no unused personal fields, and so sensitive fields (date of birth,
nationality) sit in one place.

**`guardianships`** — the explicit parent-to-child link.

This is the **only** basis on which a parent may read a student's record.

- `status` must be `active` before it grants anything. `pending` grants nothing.
  This prevents an unverified adult from claiming access to a learner.
- `verified_by_user_id` / `verified_at` record who confirmed the link.
- Check constraint `guardianships_distinct_parties` — nobody is their own
  guardian.
- Unique on `(guardian_user_id, student_user_id)`.

### Catalogue

**`countries`** — PK is the ISO code. `name_ar` present for Arabic UI.

**`cities`** — unique on `(country_code, slug)`, so `/gb/london` and
`/ca/london` can coexist.

**`schools`** — `status` is `draft | published | archived`; only `published`
should ever be publicly visible. `accreditations` is a text array of claimed
bodies — these are claims, not verified facts, and the UI must not present
them as platform-verified. `cover_image_url` / `cover_image_alt` hold the
single lead photograph shown in list and grid views; `schools_cover_image_alt_required`
enforces that a cover image is never saved without non-blank alt text
(explicitly `is not null`, not just `length(btrim(...)) > 0` — that expression
alone evaluates to `NULL`, and a `CHECK` **passes** on `NULL`, so the null test
has to be written out or an undescribed image slips straight through).

**`school_images`** — a school's photo gallery, one row per photograph. A
table rather than a `jsonb` array on `schools`, for the same reasons
`courses` and `accommodations` are tables and not arrays: `alt` can be
`NOT NULL` and non-blank at the database level; reordering or re-captioning
one photo is a single-row `UPDATE` instead of a read-modify-write of an
entire array (a lost update the moment two school staff edit the gallery at
once); and a gallery entry is a record that will grow attributes (photo
credit, moderation status, dimensions) the way `courses` did, not a blob.
`position` orders the gallery ascending and is **not** unique per school —
a unique `(school_id, position)` would make reordering impossible without
deferring the constraint, since a swap passes through a duplicate position.
Unique on `(school_id, url)`, matching the `accommodations` convention of
making a school's list idempotent to reseed. `ON DELETE CASCADE` from
`schools`.

**`school_memberships`** — links a school-role user to the school it may
administer. **This is the authorisation basis for every school-side write.** A
school user has no authority over any school it is not a member of.
`membership_role` is constrained to `owner | staff`.

**`courses`** — `unique(school_id, slug)`. Constraints:

- `courses_price_non_negative`
- `courses_week_range_valid` — `min_weeks >= 1` and `max_weeks >= min_weeks`

Indexed on `(price_currency, price_amount_minor)` for price filtering.

**`accommodations`** — per school. Constraints:

- `accommodations_price_non_negative`
- `accommodations_gender_exclusive` — a room cannot be both female-only and
  male-only
- unique on `(school_id, name)` — also what makes seeding idempotent

**`shortlist_items`** — saved schools/courses. Unique on
`(user_id, school_id, course_id)` **with `NULLS NOT DISTINCT`**, so saving a
school without a specific course deduplicates correctly. Without that modifier
two NULLs compare as distinct and duplicates slip through.

### Applications

**`applications`** — the core record.

Relationships: `student_user_id`, `created_by_user_id` (a parent applying for a
child is recorded, not substituted), `parent_user_id`,
`assigned_agent_user_id`, `school_id`, `course_id`, `accommodation_id`,
`promotion_code_id`.

`quoted_total_minor` / `quoted_currency` capture the price **at submission**,
so a later catalogue edit cannot silently change what the family was quoted.
The figure is `computeQuote` (`src/server/domain/quote.ts`): per-week tuition
for the weeks chosen (which must lie in the course's `min_weeks..max_weeks`) or
the per-course price, plus the one-off enrolment fee. Accommodation is not in
it.

`current_stage` tracks the nine-stage journey independently of `status`.

**`application_status_events`** — append-only audit trail. Never updated,
never deleted. Records `from_status`, `to_status`, `actor_user_id`, `note`.
This is what makes a decision defensible later.

**`application_journey_steps`** — per-application progress through
`discovery | application | acceptance | visa | accommodation | flight |
pre_departure | arrival | study`. Unique on `(application_id, stage)`.

Stages such as `flight` are modelled from day one even though fulfilment is
manual or simulated, so real providers attach later without reshaping data.

#### Status transitions

Statuses are **not** freely writable. Allowed transitions and the roles
permitted to drive them live in `src/server/domain/application-status.ts` and
are unit tested. Notable rules:

- `draft -> enrolled` is impossible; review cannot be skipped.
- A student cannot issue their own offer.
- A school cannot accept an offer on the applicant's behalf.
- `enrolled`, `rejected`, `withdrawn`, `cancelled` are terminal.

### Documents

**`documents`** — metadata only. File bytes live in **private** object storage.

- `storage_key` is opaque and unique. It must not be sufficient on its own to
  fetch a passport scan.
- `owner_user_id` is the person the document is _about_ (the data subject under
  PDPL); `uploaded_by_user_id` may be a parent or agent.
- `checksum_sha256` for dedupe and tamper detection.
- `documents_size_positive` check.

**`document_access_log`** — append-only. Every signed-URL issue and every
download is recorded, with a truncated IP prefix. Without this there is no way
to answer "who looked at this passport?" after an incident.

### Messaging

**`conversations`**, **`conversation_participants`**, **`messages`**.

Participation is **explicit**. Being a school user does not grant access to
every thread involving that school — a row in `conversation_participants` does.

Messages are soft-deleted so a removed message still shows as removed rather
than vanishing from a thread.

### Promotions

**`promotion_codes`** — configurable data, deliberately not hardcoded UI logic,
so marketing can add a code without a deploy and finance can see redemptions.

Constraints:

- `promotion_codes_code_unique` on `upper(code)` — codes are case-insensitive
- `promotion_codes_value_positive`
- `promotion_codes_percentage_bounded` — a percentage cannot exceed 10000 bp
  (100%), which would otherwise produce a negative price
- `promotion_codes_fixed_needs_currency` — a fixed discount is
  currency-specific
- `promotion_codes_redemptions_bounded`
- `promotion_codes_validity_ordered` — a window cannot end before it starts

Family discounts are represented by `is_family_discount` + `min_siblings`. The
flag marks intent; the rule is evaluated server-side.

**`promotion_redemptions`** — append-only. Unique on `application_id`, which
enforces **one promotion per application at the database level**, so a race
between two concurrent requests cannot stack discounts.

### AI agents (D-0036)

`ai_agents` (registry; stored implementation status, control state, permitted
tools, integrations), `ai_agent_executions` (one row per attempt; retries link
by `retry_of_execution_id`, unique), `ai_agent_events` (append-only log, identity
`seq`; trigger blocks UPDATE/DELETE/TRUNCATE), `ai_agent_approvals` (one open
approval per execution and action; `consumed` iff `consumed_at`). Invariants are
CHECK constraints, not only TypeScript. Runtime status is not a column.
Migration `0009_ai_agent_control_room.sql` ends with the two hand-written
trigger blocks; regenerate nothing over them.

### Knowledge base and support (D-0038)

`knowledge_articles` (CHECK: verified needs person, time and source; trigger: origin
immutable), `knowledge_article_versions` (trigger: no update), `support_cases`
(CHECK: resolved/closed iff `resolved_at`; reference `SUP-XXXXXXXX`). Migration
`0011_knowledge_base_and_support_cases.sql` ends with the hand-written triggers.
Migration `0015_admissions_hardening.sql` adds two CHECKs (`sent_has_approval`,
`subject_one_line`) and replaces the freeze trigger so the text cannot change while an
approval stands or after the enquiry was sent.
Migration `0014_admissions.sql` adds `admissions_enquiries` (CHECKs: approved needs a time,
unapproved has none, sent needs a time and a note, a response needs words; unique index:
one open enquiry per application; trigger: the text of an approved enquiry is frozen) and
`admissions_events` (trigger: no update except clearing a deleted staff member).
Migration `0013_complaints.sql` adds `complaints` (CHECKs: resolved needs a reply,
resolved/closed iff `resolved_at`, reference `CMP-XXXXXXXX`) and `complaint_events`
(trigger: no update; delete left possible so account removal cascades).
Migration `0012_ai_approvals_forward_only.sql` (hand-written) makes an approval move
only forward (pending to decided, approved to spent or cancelled) and freezes its
execution, action and expiry once decided.

## Roles and permissions

Authorisation currently lives in the application layer
(`src/server/auth/`), enforced server-side and unit tested.

| Role    | Scope                                                                                                |
| ------- | ---------------------------------------------------------------------------------------------------- |
| student | own record, own applications                                                                         |
| parent  | own record; a student's only via an **active** guardianship (being named grants nothing, D-0027)     |
| school  | applications to their own schools; read + status transitions, never edits to the applicant's profile |
| agent   | only applications where they are the assigned agent                                                  |
| admin   | everything; internal only                                                                            |

## Security policies

**Row-level security is NOT implemented.** See `docs/DECISIONS.md` D-0008.

Currently the database enforces _integrity_ (constraints, foreign keys,
uniqueness) and the application enforces _access_. RLS as a defence-in-depth
second layer is deferred on purpose (D-0041). Do not describe this system as
having RLS.

### The runtime database role

The website connects as a role that can read and write rows and nothing else
(D-0041). It cannot create, alter, drop or truncate a table, create a
database, or create a role.

Set it up once per environment, as the database owner, after the first
migration:

Open `scripts/sql/app-role.sql`, change the password on the line marked EDIT,
paste the whole file into the database's SQL editor (Neon: SQL Editor) while
signed in as the owner, and run it. It is safe to run twice, and it refuses to run
until the password has been changed. (The steps are also given in the chat that
asked for this; this file is the reference.)

Then, in the host's environment variables:

| Variable                | Value                                                                        |
| ----------------------- | ---------------------------------------------------------------------------- |
| `DATABASE_URL`          | the restricted role (pooled, if the host gives a pooled URL)                 |
| `DATABASE_URL_UNPOOLED` | the owner's direct URL, used only by the build step that migrates (`env.ts`) |

`src/lib/env.ts` already sends migrations to `DATABASE_URL_UNPOOLED` when it is
set, so no code changes. Run the script as the same role that runs migrations:
its `ALTER DEFAULT PRIVILEGES` covers tables that role creates later, so a new
migration needs no new grant. Re-running it with a new password rotates the
password.

Verified against this repository's integration suite: run as the restricted
role, every file passes except the one that creates a scratch database
(`prepare-database.test.ts`), which is the owner's job and is refused as it
should be.

## Migration strategy

Schema is defined in TypeScript; SQL is generated and committed.

```bash
# 1. edit src/server/db/schema/*.ts
pnpm db:generate     # writes drizzle/NNNN_*.sql
# 2. review the generated SQL — do not skip this
pnpm db:migrate      # apply
```

Rules:

- Generated SQL is committed and reviewed. CI regenerates and fails if the
  schema changed without a matching migration.
- Never hand-edit an applied migration. Add a new one.
- Never use `drizzle-kit push` against a shared or production database.
- Never alter production data manually as a substitute for a migration.
- Destructive changes go in two steps: add and backfill, then remove in a later
  release, so a rollback does not lose data.

Current migrations:

| File                              | Contents                                                       |
| --------------------------------- | -------------------------------------------------------------- |
| `drizzle/0000_initial_schema.sql` | Full initial schema: 22 tables, 16 enums, 15 check constraints |

## Seeding

`pnpm db:seed` loads catalogue reference data: 6 countries, 8 cities, 6
schools, 18 courses, 12 accommodation options, 24 gallery images (a cover plus
a four-image gallery per school), 3 promotion codes.

Verified idempotent — running it twice produces the same row counts.

The seed creates **no user accounts**, because authentication is not
implemented and a seeded account with no auth record would be misleading.

Schools and prices in the seed are **invented for development**. They are not
real businesses and the figures are not real quotes. The same rule covers the
images: the seed writes **none**. A seeded school has no `cover_image_url` and
no `school_images` rows, so a card shows the designed, labelled city tile
(D-0030) instead of a grey "PLACEHOLDER" slab. (Until W4 the seed wrote
generated SVG placeholders from `public/seed/`; migration
`0008_remove_seed_placeholder_images` is data-only and idempotent and clears
them from databases seeded before, matching only the `/seed/placeholder-%`
paths so a real photograph is never touched. The SVG files stay in
`public/seed/`, unused.)
