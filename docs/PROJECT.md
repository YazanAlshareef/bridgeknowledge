# Bridge Knowledge — product

## What it is

A platform for people in the GCC who want to study English at English language
colleges and language schools.

It is **not** a directory. A directory ends at "here are some schools". Bridge
Knowledge is intended to manage the user's whole journey — the part after
choosing a school is where most of the anxiety and most of the value sits.

## Audience

- Students in the GCC
- Parents and guardians in the GCC
- Foreign residents living in the GCC
- Parents arranging English education for their children
- Students studying English inside or outside Saudi Arabia

Design implications that follow from this audience:

- **Arabic matters.** Not as a later translation pass — as a first-class
  language, including RTL layout.
- **Parents are primary users, not observers.** A parent arranging a course for
  a teenager needs their own account, their own view, and a verified link to
  the child.
- **Minors are in scope**, which raises the bar on data handling.
- **Multi-currency is unavoidable.** Schools quote in GBP, EUR, CAD, AUD.

## The journey

```
Discover → choose destination → choose city → discover schools → compare
→ select course → apply → application updates → acceptance → communicate
→ accommodation → visa support → flights → pre-departure → arrival → study
```

Modelled in the data as nine stages: `discovery`, `application`, `acceptance`,
`visa`, `accommodation`, `flight`, `pre_departure`, `arrival`, `study`.

The later stages are represented in the schema from the start even though
fulfilment is manual or simulated, so real providers can attach later without
reshaping the data.

## Account types

Four public types plus one internal:

| Type                 | Purpose                                               |
| -------------------- | ----------------------------------------------------- |
| Student              | The learner                                           |
| Parent / Guardian    | Arranges and follows a child's study                  |
| Language School      | Receives and processes applications                   |
| Agent / Advisor      | Counsels students through the process                 |
| **Admin** (internal) | Platform management. Not a public registration option |

Permissions differ by role and are enforced server-side. See
`docs/SECURITY.md`.

## Intended scope of the first version

Functional, believable, and not dependent on every external integration.

- Public homepage
- Registration and login for all four public roles
- Student and parent profiles, with verified parent-child links
- School profiles, courses, accommodation
- Search and filtering: country, city, price, course type, duration
- Shortlisting and comparison
- Applications with a **short** first step
- Application status tracking
- Document upload
- Messaging
- Journey tracking
- Agent, school and admin dashboards
- Promotional codes and family discounts
- Realistic seeded data

### Deliberately out of scope for v1

Real airline APIs, government visa integrations, payment infrastructure,
large-scale messaging infrastructure, recommendation AI, advanced analytics,
native mobile apps.

Realistic simulated data is acceptable where an external system does not exist
yet. The prototype should still feel real.

## Product principles

1. **Ask for as little as possible, as late as possible.** The first
   application step collects who, which course, roughly when, for how long.
   Everything else is gathered when a stage actually needs it. This is both a
   conversion argument and a PDPL obligation.

2. **Never overstate what the platform is.** Bridge Knowledge is not a
   government authority. It does not grant visas or issue approvals. It helps
   people navigate those processes. This is a compliance requirement.

3. **Accreditations are claims until verified.** School-supplied accreditations
   must not be presented as platform-verified unless the platform verified
   them.

4. **A price quoted is a price honoured.** Applications capture the quoted
   total at submission so a later catalogue edit cannot silently change what a
   family was told.

5. **Decisions must be explainable later.** Application status changes are an
   append-only audit trail, because a family asking "why was I rejected in
   March?" deserves a real answer.

6. **Own identity.** Edvoy, Masiratna, LSI and similar sites are references for
   product patterns only. Do not copy their design.

## Current state

See `docs/PROJECT_STATE.md`. As of 2026-09-23 the project is a verified
foundation — toolchain, schema, authorisation model and CI — with no
user-facing features beyond a placeholder homepage.
