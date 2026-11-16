# Database entity-relationship diagrams

_The PostgreSQL tables, split into domains, with their foreign keys and the rules the database itself enforces. Drawn from the Drizzle schema in `src/server/db/schema/*.ts` and the SQL in `drizzle/*.sql` at `8fc2357` (`main`), not from the other documents._

## How to read these

- **68 tables, ten pictures.** `src/server/db/schema/` holds 68 `pgTable("...", ...)` calls in 19 of the 21 files (`enums.ts` and `index.ts` define none). Every table name comes from a plain `pgTable` call, with no helper that builds table names. `drizzle/*.sql` has 68 `CREATE TABLE` statements, and no `DROP TABLE`.
- **Key columns only.** Each table shows its primary key, its foreign keys and a few columns that carry a database-enforced rule. It is not a column list. Columns not drawn are named in the notes where they matter.
- **Entities that appear in two pictures** are repeated as a stub with only the key columns needed there (for example `users`, `schools`, `applications`). A stub is not a second table. Section "Where each table is drawn" at the end lists the one picture that shows each table in full.
- **Cardinality comes from the schema.** A foreign key column gives "many on this side". `NOT NULL` makes the parent required (`||`), a nullable column makes it optional (`|o`). A unique constraint or unique index on the foreign key column makes the child side "zero or one" (`o|`). A partial unique index is drawn as "many" because many rows can exist over time, and the index limit is written in the list under the picture.
- **Foreign keys the schema does not have are not drawn.** Where a column looks like a reference but carries none, the notes say so.
- **Delete behaviour** (`cascade`, `restrict`, `set null`) is in the schema but not drawn. The lists below state it only where it is relevant to an invariant.
- **Rendering.** All ten blocks were rendered with Mermaid 11 in Chromium during the pull-request review and none failed; re-render them after any edit. Trigger behaviour in the lists below is read from the migration SQL, not observed on a database.

## Identity, sessions and consent links

```mermaid
erDiagram
  users {
    uuid id PK
    text auth_subject UK
    text email
    user_role role
    user_status status
    timestamp terms_accepted_at
    text terms_version
    timestamp deleted_at
  }
  student_profiles {
    uuid user_id PK, FK
  }
  parent_profiles {
    uuid user_id PK, FK
  }
  agent_profiles {
    uuid user_id PK, FK
  }
  user_credentials {
    uuid user_id PK, FK
    text password_hash
  }
  sessions {
    uuid id PK
    uuid user_id FK
    text token_hash UK
    timestamp expires_at
    timestamp revoked_at
    timestamp two_factor_at
  }
  guardianships {
    uuid id PK
    uuid guardian_user_id FK
    uuid student_user_id FK
    uuid verified_by_user_id FK
    guardianship_status status
  }
  agent_links {
    uuid id PK
    uuid agent_user_id FK
    uuid student_user_id FK
    agent_link_status status
  }
  rate_limit_buckets {
    text key PK
    integer count
    timestamp reset_at
  }

  users ||--o| student_profiles : "has"
  users ||--o| parent_profiles : "has"
  users ||--o| agent_profiles : "has"
  users ||--o| user_credentials : "has"
  users ||--o{ sessions : "signs in with"
  users ||--o{ guardianships : "guardian"
  users ||--o{ guardianships : "student"
  users |o--o{ guardianships : "verified by"
  users ||--o{ agent_links : "agent"
  users ||--o{ agent_links : "student"
```

Tables in this group: `users`, `student_profiles`, `parent_profiles`, `agent_profiles`, `user_credentials`, `sessions`, `guardianships`, `agent_links`, `rate_limit_buckets`.

`rate_limit_buckets` has no foreign key (`auth.ts:108-118`; its key is a text column, and the comment at `auth.ts:96-106` gives examples such as an email or user id), so it is drawn with no line.

Enforced in the database:

- **One profile row per user.** The profile tables and `user_credentials` use `user_id` as both primary key and foreign key to `users.id`, so a user has at most one of each (`identity.ts:71-74`, `:96-99`, `:113-116`; `auth.ts:26-29`). Nothing in the schema or in the triggers in `drizzle/*.sql` checks that a user's `role` matches which profile table has a row for them.
- **Unique identity.** Email is unique case-insensitively, as an index on `lower(email)` (`identity.ts:59`). `auth_subject` has a unique index and is nullable (`identity.ts:60`).
- **Terms acceptance is a pair.** `users_terms_acceptance_pair` requires `terms_accepted_at` and `terms_version` to be both null or both set (`identity.ts:63-66`).
- **Enums.** `user_role`, `user_status` (`enums.ts:62-63`), `guardian_relationship`, `guardianship_status`, `agent_link_status`.
- **One link per pair.** `guardianships_pair_unique` on (`guardian_user_id`, `student_user_id`) and `agent_links_pair_unique` on (`agent_user_id`, `student_user_id`) (`identity.ts:163`, `:204`). Each link also has a CHECK that its two parties differ (`identity.ts:168`, `:209`).
- **Session tokens.** `sessions.token_hash` is unique (`auth.ts:64`); the table stores a hash, not the token.
- **Trigger `users_role_change_revokes_sessions`.** After an update of `users.role` that changes the value, it sets `revoked_at` on that user's sessions that are not revoked (`drizzle/0022_admin_sign_in.sql:112-123`).
- **Rate counters.** `rate_limit_buckets_count_positive` requires `count > 0` (`auth.ts:116`).

## Administrator sign-in

```mermaid
erDiagram
  users {
    uuid id PK
  }
  admin_credentials {
    uuid user_id PK, FK
    text totp_secret_enc
    timestamp enrolled_at
    bigint last_totp_step
  }
  admin_recovery_codes {
    uuid id PK
    uuid user_id FK
    text code_hash UK
    timestamp used_at
  }
  admin_login_challenges {
    uuid id PK
    uuid user_id FK
    text token_hash UK
    timestamp expires_at
    integer attempts
  }
  admin_enrolment_codes {
    uuid user_id PK, FK
    text code_hash
    timestamp expires_at
  }
  admin_audit_events {
    uuid id PK
    uuid user_id FK
    text event_type
    text outcome
    text attribution
  }

  users ||--o| admin_credentials : "has"
  users ||--o{ admin_recovery_codes : "has"
  users ||--o{ admin_login_challenges : "has"
  users ||--o| admin_enrolment_codes : "has"
  users |o--o{ admin_audit_events : "attributed to"
```

Tables in this group: `admin_credentials`, `admin_recovery_codes`, `admin_login_challenges`, `admin_enrolment_codes`, `admin_audit_events` (and `users` as a stub).

Enforced in the database:

- **At most one credential row and one enrolment code per user**, because `user_id` is the primary key of `admin_credentials` and `admin_enrolment_codes` (`admin-auth.ts:44`, `:150`). Recovery codes and login challenges are many per user.
- **Unique hashes.** `admin_recovery_codes_code_hash_unique` (`admin-auth.ts:87`) and `admin_login_challenges_token_hash_unique` (`admin-auth.ts:124`).
- **Hash shape.** Recovery and enrolment code hashes must match `^[0-9a-f]{64}$` (`admin-auth.ts:89`, `:160`).
- **Short-lived.** A login challenge must expire within 10 minutes of creation and an enrolment code within 48 hours (`admin-auth.ts:130`, `:164`). `attempts` is bounded between 0 and a constant (`admin-auth.ts:126`).
- **TOTP step.** `last_totp_step` is null or non-negative, and may be set only once `enrolled_at` is set (`admin-auth.ts:57-64`).
- **Audit events are closed sets.** CHECKs restrict `event_type`, `outcome` and `attribution` to listed values, an `unattributed` event has no `user_id`, and `fingerprint` is null or 12 hex characters (`admin-auth.ts:207-226`).
- **Audit events are append-only by trigger.** `UPDATE` is refused except for `user_id` going from a value to null with every other column unchanged. `DELETE` and `TRUNCATE` are refused (`drizzle/0022_admin_sign_in.sql:75-107`).

## Catalogue: places and schools

```mermaid
erDiagram
  users {
    uuid id PK
  }
  countries {
    char code PK
    text slug UK
  }
  cities {
    uuid id PK
    char country_code FK
    text slug
  }
  schools {
    uuid id PK
    text slug UK
    uuid city_id FK
    text partner_status
    text confidence
    text source_url
    publication_status status
  }
  school_images {
    uuid id PK
    uuid school_id FK
    text url
  }
  school_accreditations {
    uuid id PK
    uuid school_id FK
    text body
    text kind
    text confidence
  }
  school_faqs {
    uuid id PK
    uuid school_id FK
    text question_en
  }
  school_sources {
    uuid id PK
    uuid school_id FK
    text url
  }
  school_memberships {
    uuid id PK
    uuid school_id FK
    uuid user_id FK
    uuid decided_by_user_id FK
    text status
  }

  countries ||--o{ cities : "has"
  cities ||--o{ schools : "has"
  schools ||--o{ school_images : "has"
  schools ||--o{ school_accreditations : "has"
  schools ||--o{ school_faqs : "has"
  schools ||--o{ school_sources : "has"
  schools ||--o{ school_memberships : "has"
  users ||--o{ school_memberships : "member"
  users |o--o{ school_memberships : "decided by"
```

Tables in this group: `countries`, `cities`, `schools`, `school_images`, `school_accreditations`, `school_faqs`, `school_sources`, `school_memberships` (and `users` as a stub).

`countries.code` and `cities.country_code` are `char(2)`. `schools` also has a plain `accreditations` text-array column (`catalog.ts:87`), separate from the `school_accreditations` table.

Enforced in the database:

- **Unique keys.** `countries.slug` and `schools.slug` are unique (`catalog.ts:52`, `:78`). `cities_country_slug_unique` on (`country_code`, `slug`) (`catalog.ts:68`).
- **Delete behaviour.** `cities` to `countries` and `schools` to `cities` are `restrict` (`catalog.ts:62`, `:82`). The five school child tables are `cascade` (`catalog.ts:209`, `:266`, `:545`, `:601`, `:633`).
- **Provenance rules on `schools`**, all CHECKs: valid `partner_status` and `confidence` values (`:132`, `:136`), https-only `source_url` and `map_url` (`:140`, `:149`), a source needs a `checked_on` date (`:141`), `verified` confidence needs a source URL (`:145`), coordinates are both null or both in range (`:150`), email shape (`:154`), a cover image needs alt text (`:166`) (all `catalog.ts`).
- **Image permission record.** `school_images_permission_complete` requires licence and permission date when a permission reference is given (`catalog.ts:235`). One row per (`school_id`, `url`) (`catalog.ts:245`).
- **Accreditations.** Unique on (`school_id`, `body`, `kind`) (`catalog.ts:557`). CHECKs: a `claim_unverified` kind cannot be `verified`, a `registration` needs a registration number, `verified` needs a register URL and check date (`catalog.ts:575-587`).
- **FAQs and sources.** Unique on (`school_id`, `question_en`) and (`school_id`, `url`) (`catalog.ts:609`, `:640`); source URL must be https (`catalog.ts:648`).
- **Staff membership.** Unique on (`school_id`, `user_id`) (`catalog.ts:287`); `membership_role` in `owner`, `staff`; `status` in `pending`, `active`, `rejected` (`catalog.ts:289-296`). These two are text columns with CHECKs, not enums.
- **Enum.** `schools.status` is `publication_status` (`enums.ts:91`).

## Catalogue: courses, prices and shortlist

```mermaid
erDiagram
  users {
    uuid id PK
  }
  schools {
    uuid id PK
  }
  courses {
    uuid id PK
    uuid school_id FK
    text slug
    integer price_amount_minor
    char price_currency
    price_unit price_unit
    integer enrolment_fee_minor
    boolean enrolment_fee_published
    integer promo_price_minor
    date promo_ends_on
  }
  course_price_tiers {
    uuid id PK
    uuid course_id FK
    integer from_weeks
    integer price_minor
  }
  course_intakes {
    uuid id PK
    uuid course_id FK
    date starts_on
  }
  accommodations {
    uuid id PK
    uuid school_id FK
    text name
    integer price_amount_minor
    char price_currency
  }
  shortlist_items {
    uuid id PK
    uuid user_id FK
    uuid school_id FK
    uuid course_id FK
  }

  schools ||--o{ courses : "offers"
  courses ||--o{ course_price_tiers : "has"
  courses ||--o{ course_intakes : "has"
  schools ||--o{ accommodations : "offers"
  users ||--o{ shortlist_items : "saves"
  schools ||--o{ shortlist_items : "saved"
  courses |o--o{ shortlist_items : "saved"
```

Tables in this group: `courses`, `course_price_tiers`, `course_intakes`, `accommodations`, `shortlist_items` (and `schools`, `users` as stubs).

Money in this group: `courses` and `accommodations` store an integer in minor units (`price_amount_minor`) plus a three-character `char(3)` `price_currency` (`catalog.ts:325-326`, `:481-482`); the course also has integer `enrolment_fee_minor` and `promo_price_minor` (`catalog.ts:329`, `:351`). `course_price_tiers.price_minor` is an integer with no currency column of its own (`catalog.ts:427`), so its currency is whatever its course's is. No CHECK in this group tests the format of a currency code.

Enforced in the database:

- **Unique per parent.** `courses` on (`school_id`, `slug`) (`catalog.ts:370`); `accommodations` on (`school_id`, `name`) (`catalog.ts:503`); `course_price_tiers` on (`course_id`, `from_weeks`) (`catalog.ts:430`); `course_intakes` on (`course_id`, `starts_on`) (`catalog.ts:458`).
- **Shortlist uniqueness uses `NULLS NOT DISTINCT`.** `shortlist_items_unique` on (`user_id`, `school_id`, `course_id`) (`catalog.ts:681-683`; `drizzle/0000_initial_schema.sql:166`), so a school-only entry (null `course_id`) cannot be saved twice. It is a `unique()` constraint because Drizzle only offers the modifier there (comment at `catalog.ts:680`).
- **Price rules on `courses`**, all CHECKs in `catalog.ts`: price and fee non-negative (`:373`), week range valid (`:377`), an unpublished enrolment fee is zero (`:381`), price basis and confidence from a list (`:385`, `:389`), a stated basis needs a source URL and check date (`:393`), https source (`:397`), promo price and end date are both set or both null (`:402`), promo price is below the price (`:406`).
- **Accommodation rules**, CHECKs in `catalog.ts`: non-negative price (`:507`), not both female-only and male-only (`:511`), the same basis, confidence, provenance and https rules as courses (`:515-527`).
- **Tier and intake rules.** `from_weeks >= 1` and `price_minor >= 0` (`catalog.ts:434`, `:438`); intake end is not before its start (`catalog.ts:462`).
- **Enums.** `course_type`, `price_unit`, `cefr_level` (`min_english_level`), `accommodation_type`, `publication_status`.
- **Delete behaviour.** Courses, accommodations, tiers and intakes cascade from their parent (`catalog.ts:314`, `:425`, `:452`, `:476`). A shortlist row cascades from its user, school and course (`catalog.ts:663-669`).

## Applications and promotions

```mermaid
erDiagram
  users {
    uuid id PK
  }
  schools {
    uuid id PK
  }
  courses {
    uuid id PK
  }
  accommodations {
    uuid id PK
  }
  promotion_codes {
    uuid id PK
    text code
    discount_type discount_type
    integer discount_value
    char currency
    promotion_scope scope
    uuid school_id
    uuid course_id
  }
  applications {
    uuid id PK
    text reference UK
    uuid student_user_id FK
    uuid created_by_user_id FK
    uuid parent_user_id FK
    uuid assigned_agent_user_id FK
    uuid school_id FK
    uuid course_id FK
    uuid accommodation_id FK
    uuid promotion_code_id FK
    application_status status
    journey_stage current_stage
    integer quoted_total_minor
    char quoted_currency
    integer discount_applied_minor
  }
  application_status_events {
    uuid id PK
    uuid application_id FK
    uuid actor_user_id FK
    application_status to_status
  }
  application_journey_steps {
    uuid id PK
    uuid application_id FK
    journey_stage stage
    journey_step_status status
  }
  promotion_redemptions {
    uuid id PK
    uuid promotion_code_id FK
    uuid application_id FK
    uuid redeemed_by_user_id FK
    integer amount_minor
    char currency
  }

  users ||--o{ applications : "student"
  users ||--o{ applications : "created by"
  users |o--o{ applications : "parent"
  users |o--o{ applications : "assigned agent"
  schools ||--o{ applications : "applied to"
  courses ||--o{ applications : "applied for"
  accommodations |o--o{ applications : "chosen"
  promotion_codes |o--o{ applications : "quoted with"
  applications ||--o{ application_status_events : "history"
  users |o--o{ application_status_events : "actor"
  applications ||--o{ application_journey_steps : "has"
  promotion_codes ||--o{ promotion_redemptions : "redeemed as"
  applications ||--o| promotion_redemptions : "redeems"
  users |o--o{ promotion_redemptions : "redeemed by"
```

Tables in this group: `applications`, `application_status_events`, `application_journey_steps`, `promotion_codes`, `promotion_redemptions` (and `users`, `schools`, `courses`, `accommodations` as stubs).

`promotion_codes.school_id` and `course_id` are plain `uuid` columns. They have no foreign key, so they are drawn as columns only; the schema comment says the service layer checks them (`promotions.ts:40`).

Money in this group: integer minor units with a three-character currency. `applications` has `quoted_total_minor` and `discount_applied_minor` with `quoted_currency` (`applications.ts:82-84`). `promotion_redemptions` has `amount_minor` and a `NOT NULL` `currency` (`promotions.ts:113-114`). `promotion_codes.discount_value` is an integer that means basis points for a percentage and minor units for a fixed amount (comment at `promotions.ts:34`), with a nullable `currency` (`promotions.ts:37`). `quoted_currency` is nullable and no CHECK requires it when `quoted_total_minor` is set.

Enforced in the database:

- **Unique reference.** `applications.reference` (`applications.ts:36`).
- **Application checks.** Duration positive when set (`applications.ts:102`), discount non-negative (`:106`), and the assigned agent is not the student (`:112`; added in `drizzle/0007_agent_not_student.sql`).
- **One row per stage.** `application_journey_steps_unique` on (`application_id`, `stage`) (`applications.ts:176`).
- **One redemption per application.** `promotion_redemptions_application_unique` on `application_id` (`promotions.ts:120`), which is why that line is drawn as zero-or-one. `amount_minor > 0` (`promotions.ts:124`).
- **Promotion code rules.** Code unique case-insensitively, as an index on `upper(code)` (`promotions.ts:67`). CHECKs: value positive, percentage at most 10000, a fixed amount needs a currency, redemptions do not exceed the maximum, validity dates ordered (`promotions.ts:69-83`).
- **Delete behaviour.** An application restricts deletion of its student, creator, school and course (`applications.ts:40-58`). Status events, journey steps and redemptions cascade from the application (`applications.ts:131`, `:165`; `promotions.ts:109`). A redemption restricts deletion of its promotion code (`promotions.ts:102`).
- **Enums.** `application_status`, `journey_stage`, `journey_step_status`, `discount_type`, `promotion_scope`.

## Documents and messaging

```mermaid
erDiagram
  users {
    uuid id PK
  }
  schools {
    uuid id PK
  }
  applications {
    uuid id PK
  }
  documents {
    uuid id PK
    uuid owner_user_id FK
    uuid uploaded_by_user_id FK
    uuid application_id FK
    uuid reviewed_by_user_id FK
    text storage_key UK
    bigint size_bytes
    document_status status
  }
  document_access_log {
    uuid id PK
    uuid document_id FK
    uuid actor_user_id FK
    text action
  }
  conversations {
    uuid id PK
    uuid application_id FK
    uuid school_id FK
  }
  conversation_participants {
    uuid id PK
    uuid conversation_id FK
    uuid user_id FK
  }
  messages {
    uuid id PK
    uuid conversation_id FK
    uuid sender_user_id FK
    timestamp deleted_at
  }

  users ||--o{ documents : "owner"
  users ||--o{ documents : "uploaded by"
  users |o--o{ documents : "reviewed by"
  applications |o--o{ documents : "attached to"
  documents ||--o{ document_access_log : "access log"
  users |o--o{ document_access_log : "actor"
  applications |o--o| conversations : "thread"
  schools |o--o{ conversations : "with"
  conversations ||--o{ conversation_participants : "has"
  users ||--o{ conversation_participants : "joins"
  conversations ||--o{ messages : "has"
  users ||--o{ messages : "sender"
```

Tables in this group: `documents`, `document_access_log`, `conversations`, `conversation_participants`, `messages` (and `users`, `schools`, `applications` as stubs).

Enforced in the database:

- **One thread per application.** `conversations_application_unique` on `application_id` (`messaging.ts:42`). Because the column is nullable and Postgres treats nulls as distinct here, any number of conversations may have no application (comment at `messaging.ts:37-41`); this is the plain default, not `NULLS NOT DISTINCT`.
- **One participant row per person per conversation.** `conversation_participants_unique` on (`conversation_id`, `user_id`) (`messaging.ts:62`).
- **Documents.** `storage_key` is unique (`documents.ts:44`); `size_bytes > 0` (`documents.ts:68`). Enums `document_type`, `document_status`.
- **Delete behaviour.** A document restricts deletion of its owner and uploader (`documents.ts:31`, `:35`) and cascades from its application (`documents.ts:37-39`). A message restricts deletion of its sender (`messaging.ts:79`). Participants, messages and the access log cascade from their conversation or document (`messaging.ts:52`, `:76`; `documents.ts:84`).
- **Not enforced here.** No CHECK or trigger limits who may join a conversation or read a document. Those are service rules.

## Admissions, price proposals, marketing and student care

```mermaid
erDiagram
  applications {
    uuid id PK
  }
  schools {
    uuid id PK
  }
  courses {
    uuid id PK
  }
  admissions_enquiries {
    uuid id PK
    text reference UK
    uuid application_id FK
    uuid school_id FK
    uuid course_id FK
    admissions_enquiry_status status
    timestamp approved_at
    timestamp sent_at
  }
  admissions_events {
    uuid id PK
    uuid enquiry_id FK
    text kind
  }
  price_change_proposals {
    uuid id PK
    uuid course_id FK
    char currency
    integer current_price_minor
    integer proposed_price_minor
    text status
  }
  price_change_events {
    uuid id PK
    uuid proposal_id FK
    text kind
  }
  marketing_drafts {
    uuid id PK
    text reference UK
    uuid source_school_id FK
    text status
    text origin
  }
  marketing_draft_events {
    uuid id PK
    uuid draft_id FK
    text kind
  }
  care_tasks {
    uuid id PK
    uuid application_id FK
    journey_stage stage
    text kind
    text status
  }
  care_task_events {
    uuid id PK
    uuid task_id FK
    text kind
  }

  applications ||--o{ admissions_enquiries : "has"
  schools ||--o{ admissions_enquiries : "sent to"
  courses ||--o{ admissions_enquiries : "about"
  admissions_enquiries ||--o{ admissions_events : "history"
  courses ||--o{ price_change_proposals : "proposed for"
  price_change_proposals ||--o{ price_change_events : "history"
  schools |o--o{ marketing_drafts : "source school"
  marketing_drafts ||--o{ marketing_draft_events : "history"
  applications ||--o{ care_tasks : "has"
  care_tasks ||--o{ care_task_events : "history"
```

Tables in this group: `admissions_enquiries`, `admissions_events`, `price_change_proposals`, `price_change_events`, `marketing_drafts`, `marketing_draft_events`, `care_tasks`, `care_task_events` (and `applications`, `schools`, `courses` as stubs).

Not drawn: the `users` table and its foreign keys, to keep the picture readable. All are nullable and `ON DELETE SET NULL`: `admissions_enquiries.created_by_user_id`, `approved_by_user_id`, `sent_by_user_id` (`admissions.ts:48-58`); `price_change_proposals.proposed_by_user_id`, `decided_by_user_id`, `applied_by_user_id` (`pricing.ts:38-47`); `marketing_drafts.created_by_user_id`, `decided_by_user_id` (`marketing.ts:38-42`); `care_tasks.closed_by_user_id` (`student-care.ts:36`); and `actor_user_id` on each of the four event tables (`admissions.ts:132`, `pricing.ts:113`, `marketing.ts:102`, `student-care.ts:81`).

Money in this group: `price_change_proposals` has integer `current_price_minor` and `proposed_price_minor` with a `char(3)` `currency` (`pricing.ts:32-35`), and a CHECK that the currency matches `^[A-Z]{3}$` (`pricing.ts:81`). The status columns in this group are text with CHECKs, not enums, except `admissions_enquiries.status`.

Enforced in the database:

- **Unique references with a fixed format.** `admissions_enquiries.reference` `ENQ-` plus 8 characters (`admissions.ts:28`, `:79`); `marketing_drafts.reference` `MKT-` plus 8 (`marketing.ts:24`, `:56`).
- **One live enquiry per application.** Partial unique index `admissions_enquiries_one_open_uidx` on `application_id` where `status <> 'closed'` (`admissions.ts:76-78`).
- **Enquiry lifecycle CHECKs.** Approved, sent and response states each require their timestamps and notes, and a sent enquiry must have been approved (`admissions.ts:92-117`).
- **Triggers on enquiries.** `admissions_enquiries_freeze_approved` was created in `drizzle/0014_admissions.sql:62-77` and replaced in `drizzle/0015_admissions_hardening.sql:10`. Once an enquiry has `sent_at`, its subject and body cannot change. While an approval stands, they cannot change either. `admissions_events_no_update` refuses `UPDATE` on events except `actor_user_id` going to null (`0014_admissions.sql:80-95`).
- **One open price proposal per course.** Partial unique index `price_change_proposals_one_open_uidx` on `course_id` where status is `proposed` or `approved` (`pricing.ts:67-69`). Other CHECKs: status list, amounts (`proposed_price_minor` positive, at most 100000000 and different from the current price), decision and applied timestamps match the status (`pricing.ts:70-99`). `price_change_events_no_update` trigger (`drizzle/0018_price_change_proposals.sql:55-70`).
- **Marketing.** CHECKs on channel, status, origin, locale, text lengths, a decision exists exactly when the status is not `draft`, and `published_at` exists exactly when published (`marketing.ts:56-88`). Trigger `marketing_drafts_freeze_copy` blocks title and body edits once a draft is no longer `draft` (`drizzle/0021_marketing_frozen_copy.sql:6-20`). Trigger `marketing_draft_events_no_update` (`drizzle/0020_marketing_drafts.sql:50-65`).
- **Student care.** Partial unique index `care_tasks_open_unique` on (`application_id`, `stage`, `kind`) where `status = 'open'` (`student-care.ts:46-48`). CHECKs: kind in `stalled_stage`, `blocked_stage`; status in `open`, `done`, `dismissed`; `closed_at` is null exactly when open (`student-care.ts:50-65`). Trigger `care_task_events_no_update` (`drizzle/0019_student_care_tasks.sql:38-53`).
- **Event summaries** on all four event tables must be 1 to 300 characters long.
- **Delete behaviour.** Enquiries, care tasks and their events cascade from their application or parent. `admissions_enquiries.school_id` and `course_id` have no `onDelete` clause, so Postgres applies its default of refusing the delete (`admissions.ts:34-37`). Price proposals cascade from their course (`pricing.ts:30`).

## Complaints, support, knowledge, privacy and catalogue loads

```mermaid
erDiagram
  users {
    uuid id PK
  }
  applications {
    uuid id PK
  }
  complaints {
    uuid id PK
    text reference UK
    uuid user_id FK
    uuid application_id FK
    uuid assigned_to_user_id FK
    complaint_status status
    complaint_severity severity
  }
  complaint_events {
    uuid id PK
    uuid complaint_id FK
    text kind
  }
  support_cases {
    uuid id PK
    text reference UK
    uuid user_id FK
    uuid application_id FK
    uuid assigned_to_user_id FK
    support_case_status status
  }
  knowledge_articles {
    uuid id PK
    text key UK
    knowledge_status status
    knowledge_origin origin
    integer version
    uuid verified_by_user_id FK
    uuid created_by_user_id FK
  }
  knowledge_article_versions {
    uuid id PK
    uuid article_id FK
    integer version
  }
  data_requests {
    uuid id PK
    uuid user_id FK
    data_request_type type
    data_request_status status
    uuid resolved_by_user_id FK
  }
  catalogue_loads {
    text file_sha256 PK
    timestamp loaded_at
  }

  users ||--o{ complaints : "files"
  users |o--o{ complaints : "assigned to"
  applications |o--o{ complaints : "about"
  complaints ||--o{ complaint_events : "history"
  users ||--o{ support_cases : "opens"
  users |o--o{ support_cases : "assigned to"
  applications |o--o{ support_cases : "about"
  knowledge_articles ||--o{ knowledge_article_versions : "history"
  users |o--o{ knowledge_articles : "verified by"
  users |o--o{ knowledge_articles : "created by"
  users |o--o{ data_requests : "about"
  users |o--o{ data_requests : "resolved by"
```

Tables in this group: `complaints`, `complaint_events`, `support_cases`, `knowledge_articles`, `knowledge_article_versions`, `data_requests`, `catalogue_loads` (and `users`, `applications` as stubs).

`catalogue_loads` has no foreign key and nothing refers to it; the schema comment says only a deploy-time check reads it (`catalogue-loads.ts:4-10`). `complaint_events.actor_user_id` and `knowledge_article_versions.changed_by_user_id` are nullable `set null` references to `users` and are not drawn.

Enforced in the database:

- **Unique references with a fixed format.** `complaints.reference` `CMP-` plus 8 characters (`complaints.ts:30`, `:72`); `support_cases.reference` `SUP-` plus 8 (`knowledge.ts:139`, `:167`).
- **Complaint rules.** Text limits and locale `en` or `ar` (`complaints.ts:76`); `resolved_at` is set exactly when status is `resolved` or `closed` (`complaints.ts:84`); `resolved` needs a resolution note (`complaints.ts:89`). Enums `complaint_category`, `complaint_severity`, `complaint_status`.
- **Complaint history trigger.** `complaint_events_no_update` refuses `UPDATE` except `actor_user_id` going to null. `DELETE` is allowed on purpose so erasing a user is not blocked (`drizzle/0013_complaints.sql:52-72`).
- **Support cases.** Text limits and locale, and `resolved_at` set exactly when resolved or closed (`knowledge.ts:171-178`). Enum `support_case_status`.
- **Knowledge articles.** `key` is unique and must match a lowercase-hyphen pattern (`knowledge.ts:37`, `:72`); a `verified` article needs `verified_at`, a verifying user and a source URL or note (`knowledge.ts:89`); `version >= 1` (`knowledge.ts:97`). Enums `knowledge_kind`, `knowledge_status`, `knowledge_origin`, `knowledge_audience`.
- **Knowledge triggers.** `knowledge_articles_origin_immutable` refuses a change to `origin`. `knowledge_versions_no_update` refuses every `UPDATE` on `knowledge_article_versions` (`drizzle/0011_knowledge_base_and_support_cases.sql:93-116`).
- **Version numbers.** `knowledge_versions_article_version_uidx` is unique on (`article_id`, `version`) (`knowledge.ts:123`).
- **At most one open data request per kind per person.** Partial unique index `data_requests_one_open_per_type` on (`user_id`, `type`) where `status = 'open'` (`privacy.ts:47-49`). `resolved_at` is null exactly when open (`privacy.ts:51`). Enums `data_request_type`, `data_request_status`. `user_id` is nullable with `set null` (`privacy.ts:27-29`).
- **Catalogue loads.** The primary key is the file hash, and a CHECK requires 64 lowercase hex characters (`catalogue-loads.ts:15`, `:25`).

## Agent control room

```mermaid
erDiagram
  ai_agents {
    uuid id PK
    text key UK
    uuid parent_agent_id FK
    ai_agent_tier tier
    ai_agent_department department
    ai_agent_control_state control_state
  }
  ai_agent_tasks {
    uuid id PK
    text reference UK
    uuid parent_task_id FK
    uuid assignee_agent_id FK
    uuid created_by_agent_id FK
    uuid execution_id FK
    ai_task_status status
    smallint depth
  }
  ai_agent_executions {
    uuid id PK
    uuid agent_id FK
    text task_id
    uuid retry_of_execution_id FK
    integer attempt
    ai_execution_status status
  }
  ai_agent_events {
    uuid id PK
    bigint seq UK
    uuid agent_id FK
    uuid execution_id FK
    uuid org_task_id FK
  }
  ai_agent_approvals {
    uuid id PK
    uuid agent_id FK
    uuid execution_id FK
    text action_key
    ai_approval_status status
  }
  ai_agent_decisions {
    uuid id PK
    uuid task_id FK
    uuid agent_id FK
    uuid execution_id FK
  }
  ai_agent_contacts {
    uuid id PK
    uuid task_id FK
    uuid agent_id FK
    uuid execution_id FK
    uuid approval_id FK
    ai_contact_status status
  }
  ai_agent_code_changes {
    uuid id PK
    uuid agent_id FK
    uuid task_id FK
    ai_code_change_kind kind
    text repo
  }

  ai_agents |o--o{ ai_agents : "parent of"
  ai_agents ||--o{ ai_agent_tasks : "assigned"
  ai_agents |o--o{ ai_agent_tasks : "created"
  ai_agent_tasks |o--o{ ai_agent_tasks : "parent of"
  ai_agent_executions |o--o{ ai_agent_tasks : "run by"
  ai_agents ||--o{ ai_agent_executions : "runs"
  ai_agent_executions |o--o| ai_agent_executions : "retry of"
  ai_agents ||--o{ ai_agent_events : "emits"
  ai_agent_executions |o--o{ ai_agent_events : "during"
  ai_agent_tasks |o--o{ ai_agent_events : "during"
  ai_agents ||--o{ ai_agent_approvals : "asks"
  ai_agent_executions ||--o{ ai_agent_approvals : "waits on"
  ai_agent_tasks ||--o{ ai_agent_decisions : "records"
  ai_agents ||--o{ ai_agent_decisions : "makes"
  ai_agent_executions |o--o{ ai_agent_decisions : "during"
  ai_agent_tasks ||--o{ ai_agent_contacts : "records"
  ai_agents ||--o{ ai_agent_contacts : "drafts"
  ai_agent_executions |o--o{ ai_agent_contacts : "during"
  ai_agent_approvals |o--o| ai_agent_contacts : "authorises"
  ai_agents ||--o{ ai_agent_code_changes : "reports"
  ai_agent_tasks |o--o{ ai_agent_code_changes : "for"
```

Tables in this group: `ai_agents`, `ai_agent_tasks`, `ai_agent_executions`, `ai_agent_events`, `ai_agent_approvals`, `ai_agent_decisions`, `ai_agent_contacts`, `ai_agent_code_changes`.

Not drawn: foreign keys to `users`, all nullable and `ON DELETE SET NULL`: `ai_agent_tasks.created_by_user_id` (`ai-agents.ts:215`), `ai_agent_executions.cancel_requested_by_user_id` (`ai-agents.ts:328`), `ai_agent_events.actor_user_id` (`ai-agents.ts:442`), `ai_agent_approvals.decided_by_user_id` (`ai-agents.ts:500`).

Three relationships to read carefully:

- **`ai_agent_executions.task_id` is not a foreign key.** It is a plain `text` column (`ai-agents.ts:309`). The foreign key from a task to an execution runs the other way, `ai_agent_tasks.execution_id` (`ai-agents.ts:222`), and is not unique, so one execution can be named by several tasks.
- **`ai_agent_contacts` to `ai_agent_approvals` is zero-or-one only because of a hand-written index.** `ai_agent_contacts_approval_uidx` is a unique index on `approval_id` where it is not null, written in the migration and not in the Drizzle schema (`drizzle/0023_agent_org_control_plane.sql:363-365`). The Drizzle schema alone shows a plain nullable foreign key (`agent-org.ts:113`).
- **The retry link is zero-or-one both ways** because of a partial unique index on `retry_of_execution_id` (`ai-agents.ts:365-367`).

Enforced in the database:

- **Unique keys.** `ai_agents.key` (`ai-agents.ts:47`), `ai_agent_tasks.reference` (`ai-agents.ts:196`), and a unique index on the generated-always identity column `ai_agent_events.seq` (`ai-agents.ts:423`, `:452`).
- **Self-references use `restrict`.** `ai_agents_parent_fk` (`ai-agents.ts:163-167`) and `ai_agent_tasks_parent_fk` (`ai-agents.ts:237-241`). Every foreign key in these eight tables is `restrict` or `set null`; `grep cascade` finds none in `ai-agents.ts` or `agent-org.ts`.
- **Organisation shape.** `ai_agents_org_shape` fixes which tier may have which department and parent, and an agent is not its own parent (`ai-agents.ts:170`). Trigger `ai_agents_parent_placement` also checks the parent's tier and department and refuses a loop (`drizzle/0023_agent_org_control_plane.sql:188-237`).
- **Agent state rules.** CHECKs for disabled and paused state, a connected agent has a connection time, permitted tools do not overlap prohibited actions, list sizes bounded (`ai-agents.ts:121-160`).
- **Task tree.** `ai_agent_tasks_depth_matches_parent` limits depth to 0 to 3 (`ai-agents.ts:267`); trigger `ai_agent_tasks_tree_guard` sets depth, forbids re-parenting, keeps finished tasks final and refuses `done` while a subtask is open (`0023_agent_org_control_plane.sql:241-290`).
- **Executions.** Unique on (`agent_id`, `task_id`, `attempt`) (`ai-agents.ts:359`). CHECKs: finished exactly when terminal, progress current and total together, a failed run has an error summary, `attempt = 1` exactly when there is no retry parent, token and cost fields consistent (`ai-agents.ts:373-402`).
- **Events are append-only.** Trigger `ai_agent_events_append_only` refuses `UPDATE` and `DELETE` except `actor_user_id` going to null, or a transaction that sets `bk.allow_event_purge` to `on`; a second trigger refuses `TRUNCATE` on the same condition (`drizzle/0009_ai_agent_control_room.sql:155-192`).
- **Approvals.** Partial unique index on (`execution_id`, `action_key`) where status is `pending` or `approved` (`ai-agents.ts:512-514`). CHECKs tie decision, consumption and expiry to the status (`ai-agents.ts:515-531`). Trigger `ai_agent_approvals_forward_only` limits status moves and freezes agent, execution and action (`drizzle/0012_ai_approvals_forward_only.sql:6-31`).
- **Decisions are append-only** by trigger `ai_agent_decisions_append_only` (`0023_agent_org_control_plane.sql:293-301`), with CHECKs on text and option bounds (`agent-org.ts:67-78`).
- **Contacts.** Partial unique index on (`provider`, `provider_message_id`) where the message id is not null (`agent-org.ts:131-133`). CHECKs: the recipient is a typed reference, a `sent` contact has an approval, a provider and a message id (`agent-org.ts:134-158`). Trigger `ai_agent_contacts_guard` limits status moves and requires a consumed approval for the same agent (`0023_agent_org_control_plane.sql:305-362`).
- **Code changes.** Partial unique indexes per commit and per pull request (`agent-org.ts:199-204`). CHECKs: repo shape, a 40-hex commit or a positive PR number matching the kind, not `main` or `master`, https URL, `verified_at` set exactly when the source is `github` (`agent-org.ts:210-235`). Trigger `ai_agent_code_changes_guard` (`0023_agent_org_control_plane.sql:368-386`).
- **Enums** include `ai_agent_tier`, `ai_agent_department`, `ai_agent_control_state`, `ai_task_status`, `ai_execution_status`, `ai_approval_status`, `ai_contact_status`, `ai_code_change_kind` (defined in `enums.ts:110-165`).

## Agent runtime: jobs, schedules, findings and settings

```mermaid
erDiagram
  ai_agents {
    uuid id PK
    text key UK
  }
  ai_agent_executions {
    uuid id PK
  }
  ai_agent_jobs {
    uuid id PK
    text agent_key FK
    text kind
    text status
    text dedupe_key
    text schedule_slot
    uuid execution_id FK
  }
  ai_agent_schedules {
    text key PK
    text agent_key FK
    integer interval_seconds
    boolean enabled
  }
  ai_agent_findings {
    uuid id PK
    text agent_key FK
    text dedupe_key UK
    text status
  }
  ai_runtime_settings {
    smallint id PK
    boolean paused
    integer max_concurrent_jobs
  }
  ai_worker_heartbeats {
    text worker PK
    timestamp last_tick_at
  }
  project_blockers {
    uuid id PK
    text key UK
    text status
  }
  ai_model_usage {
    uuid id PK
    text agent_key
    bigint estimated_cost_micro_usd
  }
  ai_integration_checks {
    uuid id PK
    text integration_key
    uuid checked_by_user_id FK
  }

  ai_agents |o--o{ ai_agent_jobs : "by agent key"
  ai_agents |o--o{ ai_agent_schedules : "by agent key"
  ai_agents |o--o{ ai_agent_findings : "by agent key"
  ai_agent_executions |o--o{ ai_agent_jobs : "run as"
```

Tables in this group: `ai_agent_jobs`, `ai_agent_schedules`, `ai_agent_findings`, `ai_runtime_settings`, `ai_worker_heartbeats`, `project_blockers`, `ai_model_usage`, `ai_integration_checks` (and `ai_agents`, `ai_agent_executions` as stubs).

Not drawn: foreign keys to `users`, all nullable and `ON DELETE SET NULL`: `ai_runtime_settings.paused_by_user_id` (`agent-runtime.ts:34`), `ai_agent_jobs.created_by_user_id` (`:101`), `ai_agent_findings.resolved_by_user_id` (`:269`), `project_blockers.updated_by_user_id` (`:328`), and `ai_integration_checks.checked_by_user_id` (`ai-agents.ts:556`), which is the one `users` line shown as a column above without a relationship line.

Relationships to read carefully:

- **These foreign keys point at `ai_agents.key`, a text column, not at `ai_agents.id`.** `ai_agent_jobs.agent_key`, `ai_agent_schedules.agent_key` and `ai_agent_findings.agent_key` (`agent-runtime.ts:77`, `:177`, `:248`), all nullable, `restrict`.
- **`ai_model_usage.agent_key` has no foreign key** (`agent-runtime.ts:376`), and neither does `ai_integration_checks.integration_key` (`ai-agents.ts:549`). Both are plain text.
- **`ai_agent_jobs.schedule_slot` is not a foreign key to `ai_agent_schedules`.** It is a plain text column with a unique index (below), so no line joins jobs to schedules.

Money: `ai_agent_executions.estimated_cost_micro_usd` (`ai-agents.ts:336`) and `ai_model_usage.estimated_cost_micro_usd` (`agent-runtime.ts:382`) are `bigint` in millionths of a US dollar, named in the column. They are not minor units with an ISO currency column.

Enforced in the database:

- **Single settings row.** `ai_runtime_settings_singleton` requires `id = 1` (`agent-runtime.ts:47`); concurrency caps are bounded 1 to 10 and 1 to 5 (`agent-runtime.ts:48`); `paused` matches `paused_at` (`agent-runtime.ts:53`).
- **Job de-duplication.** Partial unique index on `dedupe_key` where it is set and the status is `queued` or `running` (`agent-runtime.ts:127-131`). Partial unique index on `schedule_slot` where it is set (`agent-runtime.ts:132-134`), so one job per schedule slot.
- **Job lease and state.** CHECKs: status in a list, attempts within the maximum, payload at most 8000 bytes, a `running` job has `locked_by` and `locked_until`, `finished_at` is set exactly when the status is terminal, a failed job has an error (`agent-runtime.ts:135-166`).
- **Schedules.** Key format, interval 60 seconds to 30 days, payload size (`agent-runtime.ts:201-211`).
- **Findings.** `dedupe_key` has a plain (not partial) unique index (`agent-runtime.ts:274`). CHECKs: severity and status lists, `resolved_at` set exactly when resolved or dismissed, size bounds (`agent-runtime.ts:276-288`).
- **Blockers.** `key` is unique and must look like `BLK-` plus 3 or 4 digits (`agent-runtime.ts:304`, `:334`); category, status and `blocks` values come from lists; `resolved_at` matches the status (`agent-runtime.ts:334-354`).
- **Model usage.** `outcome` from a list, token and cost fields consistent, purpose length (`agent-runtime.ts:394-407`).
- **Heartbeat.** `ai_worker_heartbeats.worker` is the primary key, so one row per worker name (`agent-runtime.ts:222`).
- **Status columns here are text with CHECKs**, not enums.

## Where each table is drawn

All 68 tables appear in exactly one picture in full. Stubs (only the key columns needed there) are repeated in the others.

| Picture                                        | Tables drawn in full                                                                                                                                                         | Count |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Identity, sessions and consent links           | `users`, `student_profiles`, `parent_profiles`, `agent_profiles`, `user_credentials`, `sessions`, `guardianships`, `agent_links`, `rate_limit_buckets`                       | 9     |
| Administrator sign-in                          | `admin_credentials`, `admin_recovery_codes`, `admin_login_challenges`, `admin_enrolment_codes`, `admin_audit_events`                                                         | 5     |
| Catalogue: places and schools                  | `countries`, `cities`, `schools`, `school_images`, `school_accreditations`, `school_faqs`, `school_sources`, `school_memberships`                                            | 8     |
| Catalogue: courses, prices and shortlist       | `courses`, `course_price_tiers`, `course_intakes`, `accommodations`, `shortlist_items`                                                                                       | 5     |
| Applications and promotions                    | `applications`, `application_status_events`, `application_journey_steps`, `promotion_codes`, `promotion_redemptions`                                                         | 5     |
| Documents and messaging                        | `documents`, `document_access_log`, `conversations`, `conversation_participants`, `messages`                                                                                 | 5     |
| Admissions, price proposals, marketing, care   | `admissions_enquiries`, `admissions_events`, `price_change_proposals`, `price_change_events`, `marketing_drafts`, `marketing_draft_events`, `care_tasks`, `care_task_events` | 8     |
| Complaints, support, knowledge, privacy, loads | `complaints`, `complaint_events`, `support_cases`, `knowledge_articles`, `knowledge_article_versions`, `data_requests`, `catalogue_loads`                                    | 7     |
| Agent control room                             | `ai_agents`, `ai_agent_tasks`, `ai_agent_executions`, `ai_agent_events`, `ai_agent_approvals`, `ai_agent_decisions`, `ai_agent_contacts`, `ai_agent_code_changes`            | 8     |
| Agent runtime                                  | `ai_agent_jobs`, `ai_agent_schedules`, `ai_agent_findings`, `ai_runtime_settings`, `ai_worker_heartbeats`, `project_blockers`, `ai_model_usage`, `ai_integration_checks`     | 8     |

The counts add up to 68.

Not drawn anywhere: columns other than the key ones, indexes that only speed up queries, Drizzle `relations()` declarations (they are query helpers and create no table or constraint), and the foreign keys to `users` that the notes list as not drawn.

## Drawn from

| Picture                    | Source files                                                                                                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and sessions      | `src/server/db/schema/identity.ts`, `src/server/db/schema/auth.ts`, `src/server/db/schema/enums.ts`, `drizzle/0022_admin_sign_in.sql`                                   |
| Administrator sign-in      | `src/server/db/schema/admin-auth.ts`, `drizzle/0022_admin_sign_in.sql`                                                                                                  |
| Catalogue (both pictures)  | `src/server/db/schema/catalog.ts`, `drizzle/0000_initial_schema.sql`                                                                                                    |
| Applications, promotions   | `src/server/db/schema/applications.ts`, `src/server/db/schema/promotions.ts`, `drizzle/0007_agent_not_student.sql`                                                      |
| Documents and messaging    | `src/server/db/schema/documents.ts`, `src/server/db/schema/messaging.ts`, `drizzle/0003_one_conversation_per_application.sql`                                           |
| Admissions, pricing, care  | `src/server/db/schema/admissions.ts`, `pricing.ts`, `marketing.ts`, `student-care.ts`; `drizzle/0014`, `0015`, `0018`, `0019`, `0020`, `0021` migrations                |
| Complaints, knowledge etc. | `src/server/db/schema/complaints.ts`, `knowledge.ts`, `privacy.ts`, `catalogue-loads.ts`; `drizzle/0011`, `0013` migrations                                             |
| Agent control room         | `src/server/db/schema/ai-agents.ts`, `agent-org.ts`; `drizzle/0009_ai_agent_control_room.sql`, `0012_ai_approvals_forward_only.sql`, `0023_agent_org_control_plane.sql` |
| Agent runtime              | `src/server/db/schema/agent-runtime.ts`, `ai-agents.ts`                                                                                                                 |
| Table count                | `src/server/db/schema/index.ts` (the re-exports), `drizzle/*.sql` (68 `CREATE TABLE` statements)                                                                        |
