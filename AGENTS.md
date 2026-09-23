# AI Collaboration Instructions

This document contains universal instructions for every coding AI working on the Bridge Knowledge repository.

## Project Overview

Bridge Knowledge is a modern platform for people in the GCC who want to study English through English language colleges and language schools.

## Repository Structure

- GitHub is the source of truth for the project.
- Do not assume that another AI knows anything that is not recorded in the repository.
- Before doing meaningful work, always inspect the current repository state and read the shared project instructions and state files.

## Priority Order for Resolving Project Information

When resolving project information, use this priority order:

1. Current repository code
2. AGENTS.md (this file)
3. CLAUDE.md and other project rules
4. docs/PROJECT_STATE.md
5. docs/ARCHITECTURE.md
6. docs/DECISIONS.md
7. docs/AI_HANDOFF.md
8. docs/TASKS.md
9. README.md
10. Conversation instructions

**Never assume an old AI response is more authoritative than the current repository.**

Code is the final implementation truth. Documentation should describe reality, not an imagined future state.

## Before Starting Work

1. Check `git status`
2. Fetch relevant remote updates
3. Read `docs/PROJECT_STATE.md`
4. Read `docs/AI_HANDOFF.md`
5. Determine whether another agent has recently modified the same area

## Before Finishing Work

1. Run relevant tests
2. Run linting
3. Run type checking (if applicable)
4. Run build checks
5. Review the diff
6. Update `docs/PROJECT_STATE.md`
7. Update `docs/AI_HANDOFF.md`
8. Commit meaningful changes
9. Push the branch when appropriate

## Git Collaboration Rules

- Do not directly force-push
- Do not rewrite shared history
- Do not delete another AI's work
- Do not reset the repository in a destructive way unless explicitly authorized
- Do not overwrite unrelated changes
- Do not casually edit files that another agent is currently working on
- Use branches for meaningful changes
- Use descriptive branch names such as:
  - `ai/quinn-feature-name`
  - `ai/claude-feature-name`
  - `ai/gemini-feature-name`
- The production branch (`main`) should be protected
- Prefer pull requests for meaningful changes
- Never merge code merely because it compiles

## Security Rules

These rules are mandatory:

- **Never expose secret API keys in frontend code**
- **Never hardcode secrets** (API secrets, database passwords, service-role credentials, private signing keys, OAuth client secrets, encryption keys, production tokens)
- Secrets must remain server-side and/or in the appropriate secure secret-management system
- Use environment variables for local development
- Maintain a safe `.env.example` without real credentials
- Never commit `.env` files containing secrets
- Never place sensitive information in URLs unnecessarily
- Enforce authorization on the server and database layer (not just frontend)
- Validate user input and file uploads
- Protect against common web application vulnerabilities
- Use least privilege
- Use secure authentication and session management
- Use rate limiting where appropriate
- Do not expose internal administrative functionality to ordinary users

## Working Behavior

- Do not pretend something works when it has not been tested
- Do not say "implemented" unless the relevant code exists
- Do not claim a database is connected unless the application actually connects to it
- Do not claim an external integration works unless it has been tested
- Do not hide errors in documentation
- Record known limitations honestly
- When you encounter uncertainty: inspect the repository, inspect available documentation, make the smallest reasonable decision, document the decision
- Do not make unnecessary architectural decisions simply to appear complete

## Documentation Files

Maintain these files as part of your work:

- `docs/PROJECT.md` - Product vision, target audience, and overall scope
- `docs/PROJECT_STATE.md` - Current state of the project
- `docs/AI_HANDOFF.md` - Handoff between AIs
- `docs/ARCHITECTURE.md` - Application architecture documentation
- `docs/DATABASE.md` - Database entities, tables, relationships, security
- `docs/DESIGN_SYSTEM.md` - Evolving design system
- `docs/DECISIONS.md` - Important technical and product decisions
- `docs/TASKS.md` - Task list (completed, in progress, blocked, next, future)
- `docs/TESTING.md` - Testing strategy and results
- `docs/SECURITY.md` - Security documentation

## Technology Stack

The project uses a modern web stack designed with mobile applications in mind:

- TypeScript
- React-based web framework (Next.js)
- Modern CSS system (Tailwind CSS)
- PostgreSQL-based backend
- Managed authentication
- Managed file storage
- Server-side API/business logic

See `docs/ARCHITECTURE.md` for detailed architecture.

## Definition of Done

A feature is not complete merely because the page renders. Verify:

- Authentication works
- Authorization is enforced server-side
- Forms validate correctly
- Database interactions work
- Tests pass
- Linting passes
- Type checking passes (if applicable)
- Production build succeeds
