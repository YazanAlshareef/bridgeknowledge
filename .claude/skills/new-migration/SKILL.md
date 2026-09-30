---
name: new-migration
description: Change the database schema safely in this repo — edit the Drizzle schema, generate a reviewed SQL migration, backfill before changing defaults, name every constraint, apply it, and prove the constraint with a test. Use for any new table, column, index, enum value or CHECK.
disable-model-invocation: true
---

# New migration

Committed migrations are never edited (a hook refuses it): they may already
have run in CI or production. Every change is a new migration.

## 1. Change the schema

Edit `src/server/db/schema/*.ts`. Rules this codebase relies on:

- Enums come from `src/server/domain/enums.ts` (`as const` arrays), then
  `pgEnum` in `src/server/db/schema/enums.ts`.
- Every CHECK and unique index has an explicit, descriptive name
  (`applications_agent_not_student`), because tests assert the name.
- An invariant the app depends on goes in the database, not only in
  TypeScript (CLAUDE.md review checklist item 8).
- `nullsNotDistinct()` exists on `unique()`, not on `uniqueIndex()`.
- `promotions.ts` and `applications.ts` import each other; keep
  `references(() => ...)` lazy.

## 2. Generate

```bash
pnpm db:generate --name <short_snake_case_change>
```

Read the generated `drizzle/NNNN_<name>.sql` before anything else.

## 3. Backfill before tightening

Adding a NOT NULL column, or a default that differs from what existing
rows should get? Edit the NEW, uncommitted SQL so existing rows get the
right value first, then the new default (migration 0005 adds `status` with
default `active` for existing memberships, then switches the default to
`pending`). Only an uncommitted migration may be edited.

## 4. Apply and test

```bash
pnpm db:migrate
```

Add a test proving the database refuses bad data. Drizzle wraps driver
errors, so walk the cause chain for `constraint_name`
(see `expectRejected` in `tests/integration/schema-constraints.test.ts`).
Watch it fail before the constraint exists.

## 5. Deploys

Nothing else to do: production builds run `scripts/prepare-database.ts`
(D-0025, D-0028), which applies pending migrations under a lock, and
`/api/v1/health` compares applied migrations with `drizzle/meta/_journal.json`.
A migration must not break the code still serving while it runs.

Finish with `pnpm verify:all`, then the `pr-gate` skill.
