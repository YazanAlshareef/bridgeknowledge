# Architecture

Last reviewed: 2026-09-23

## Canonical status

This document describes **the one canonical architecture**, ratified in
`docs/DECISIONS.md` D-0010. Canonical branch: `main`.

No competing architecture exists in this repository, and none may be
introduced. An agent who disagrees with a ruling should supersede D-0010 in a
pull request rather than build an alternative alongside it.

## Technology choices

| Layer                  | Choice                                 | Version           |
| ---------------------- | -------------------------------------- | ----------------- |
| Language               | TypeScript (strict)                    | 5.9               |
| Web framework          | Next.js, App Router                    | 16.3              |
| UI runtime             | React                                  | 19.2              |
| Styling                | Tailwind CSS v4, CSS custom properties | 4.3               |
| Database               | PostgreSQL                             | 16 (15+ required) |
| Data access            | Drizzle ORM + `postgres` driver        | 0.45 / 3.4        |
| Migrations             | drizzle-kit                            | 0.31              |
| Validation             | Zod                                    | 4.6               |
| Unit/integration tests | Vitest                                 | 5.0               |
| Browser tests          | Playwright                             | 1.63              |
| Package manager        | pnpm                                   | 10.33             |
| Runtime                | Node.js                                | 22                |

Authentication and file storage are **not chosen yet** — see
`docs/DECISIONS.md` D-0006 and D-0007. Nothing in the codebase depends on a
particular provider for either.

## The constraint that shaped this design

The product brief requires that Android and iOS apps later reuse the same
backend and business logic.

The default Next.js idiom — business logic inside Server Components and Server
Actions — cannot satisfy that. Native apps cannot invoke a Server Action.
Building that way would mean rewriting the backend to ship mobile.

So the logic lives in a **framework-agnostic service layer**, exposed over a
**versioned HTTP API** that the web app and the future mobile apps both
consume. Next.js is a client of that layer, not the owner of it.

This is enforced by ESLint (`eslint.config.mjs`), not just documented:
`src/server/**` may not import `next`, `next/*`, `react`, `react-dom`, or any
UI module. Breaking it fails CI.

## Layering

```
┌─────────────────────────────────────────────────────────────┐
│ Clients                                                      │
│   Next.js web app (src/app)    Future: Android, iOS          │
└──────────────────────────┬──────────────────────────────────┘
                           │  HTTP, /api/v1/*
┌──────────────────────────▼──────────────────────────────────┐
│ src/app/api/v1/**   Transport adapter                        │
│   parse request -> build Actor -> call service -> map errors │
│   Thin. Contains no business rules.                          │
└──────────────────────────┬──────────────────────────────────┘
┌──────────────────────────▼──────────────────────────────────┐
│ src/server/   PORTABLE. No framework imports.                │
│                                                              │
│   services/   Business operations. First arg is always Actor.│
│   auth/       Actor type + authorisation predicates.         │
│   domain/     Enums, state machines. Pure, no I/O.           │
│   db/         Drizzle schema + connection.                   │
│   http/       AppError -> status code. Only status-code file.│
└──────────────────────────┬──────────────────────────────────┘
┌──────────────────────────▼──────────────────────────────────┐
│ PostgreSQL — constraints enforce invariants independently    │
└─────────────────────────────────────────────────────────────┘
```

### Why an `Actor` parameter instead of an ambient session

Every service takes an `Actor` as its first argument (`src/server/auth/context.ts`).
There is no global "current user" lookup.

Three reasons:

1. The same service works from an HTTP route, a background job, a seed script,
   or a future mobile endpoint, with no change.
2. Authorisation becomes a **type-level obligation**. You cannot call a service
   without deciding who is calling it.
3. Tests can construct any actor without mocking a framework.

`Actor` is one of:

- `{ kind: "anonymous" }`
- `{ kind: "user", userId, role, schoolIds, guardedStudentIds }`
- `{ kind: "system", reason }` — trusted internal callers only

`schoolIds` and `guardedStudentIds` are carried on the actor so that ownership
questions ("is this parent a verified guardian of this student?") are answered
without a second query inside every predicate.

> **Not built yet:** nothing currently constructs a `user` actor from a
> request, because authentication is not implemented. The type, the predicates
> and their tests exist; the request-to-actor step does not.

## Frontend architecture

- App Router, React Server Components by default.
- Client components only where interactivity requires it.
- Design tokens are CSS custom properties in `src/app/globals.css`, surfaced to
  Tailwind via `@theme inline`. Components reference tokens
  (`bg-surface`, `text-ink-muted`), never raw hex values.
- Reusable primitives live in `src/components/ui/`.
- No webfont is loaded. The system font stack includes Arabic fallbacks, and
  the build does not depend on a network fetch.
- Arabic / RTL is anticipated (`dir` on `<html>`) but not implemented.

## Backend architecture

### API

Routes live under `/api/v1/`. The `v1` prefix exists from day one so mobile
clients, which cannot be force-updated, can be supported across changes.

Response envelope:

```jsonc
// success
{ "data": { ... } }

// failure
{ "error": { "code": "forbidden", "message": "...", "details": { ... } } }
```

Error codes map to HTTP status in `src/server/http/responses.ts` — the only
file that knows about status codes.

`withErrorHandling` wraps every route. An unexpected throw is logged
server-side and returned as a generic 500. Stack traces, SQL and table names
are never returned to a client.

Implemented so far: `GET /api/v1/health`.

### Services

A service:

- takes an `Actor` first,
- validates its own input,
- checks authorisation itself rather than trusting its caller,
- throws `AppError` and never builds a `Response`.

## Database architecture

PostgreSQL, accessed through Drizzle. Schema is defined in TypeScript under
`src/server/db/schema/`, and migrations are generated from it and committed.

Design principles:

- Domain vocabularies are declared once in `src/server/domain/enums.ts` and the
  Postgres enums are generated from those arrays, so the two cannot drift.
- Real invariants are **database constraints**, not only TypeScript. A future
  service that forgets a check still cannot write contradictory data.
- Money is an integer in minor units plus an ISO 4217 code.
- Sensitive state changes are append-only (`application_status_events`,
  `document_access_log`).

Full entity documentation: `docs/DATABASE.md`.

## Authentication

**Not implemented.** See `docs/DECISIONS.md` D-0006.

The schema is provider-neutral: `users.auth_subject` holds the opaque subject
identifier from whichever provider is chosen. No password hash column exists,
and none should be added without an explicit decision.

Requirements the eventual choice must satisfy:

- Issues a credential a native mobile client can hold and refresh.
- Supports email/password plus at least one social provider.
- Allows the server to derive a verified user identity per request.

## Authorisation

Enforced server-side, in two layers:

1. **Application layer** — pure predicates in `src/server/auth/`, unit tested.
   `canAccessStudent`, `canAdministerSchool`, `canAccessApplication`, plus the
   status-transition rules in `src/server/domain/application-status.ts`.
2. **Database layer** — constraints today; row-level security is planned but
   **not implemented** (D-0008).

The frontend is never the security boundary. Hiding UI is presentation only.

Role summary:

| Role    | Can see                                                                                                |
| ------- | ------------------------------------------------------------------------------------------------------ |
| student | their own record and applications                                                                      |
| parent  | their own record; a student's only via an **active** guardianship or by being named on the application |
| school  | applications sent to schools they are a member of; never the applicant's editable profile              |
| agent   | only applications explicitly assigned to them                                                          |
| admin   | everything; internal only, never a public registration option                                          |

## File storage

**Not implemented.** See `docs/DECISIONS.md` D-0007.

The `documents` table stores metadata and an opaque `storage_key`. The design
requirement is fixed regardless of provider: the bucket is private, the key
alone grants nothing, and access is via a short-lived signed URL issued after a
server-side authorisation check and recorded in `document_access_log`.

## Integrations

None are live. Visa, flights, accommodation booking and payments are
represented in the data model as journey stages so real providers can be
attached later without reshaping the schema. Until then these stages are
tracked manually or with simulated data.

Bridge Knowledge is an independent platform. It does not grant visas or issue
government approvals, and no copy may imply otherwise.

## Deployment

**Nothing is deployed.** There is no hosting account, domain, or production
database. See `docs/DECISIONS.md` D-0009.

The application builds as a standard Next.js app and needs a Postgres 15+
instance. `GET /api/v1/health` returns 200 when the database is reachable and
503 when it is not, suitable as a readiness probe.
