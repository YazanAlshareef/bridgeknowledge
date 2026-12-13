## What changed

<!-- One paragraph: the behaviour before, the behaviour after, and why. -->

## Why

<!-- The problem or decision this answers. Link the decision record (docs/DECISIONS.md) if one applies. -->

## Verification

<!-- Paste the real commands you ran and their results. Do not tick a check you did not run. -->

- [ ] `pnpm verify`
- [ ] `pnpm verify:all` (needs Postgres 15+), when `src/server/` or the schema changed
- [ ] `pnpm test:e2e`, when `src/app/` or a user journey changed
- [ ] `pnpm db:generate` reports no changes, when the schema changed

## Checklist for the reviewer

- [ ] Authorisation is checked on the server, against the `Actor`
- [ ] No data leaves a parent, agent or school's own scope
- [ ] Money stays in integer minor units
- [ ] No secret moved into a `NEXT_PUBLIC_` variable or a client component
- [ ] Any new invariant is enforced in the database, not only in TypeScript
- [ ] Docs match the behaviour after this change

## Risks and rollback

<!-- What could go wrong in Production, and how to undo it. Say "none" only if that is true. -->
