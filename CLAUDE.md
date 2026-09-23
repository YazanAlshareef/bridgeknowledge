# CLAUDE.md - Technical Lead Instructions

This document contains instructions specifically useful for Claude Code, the technical lead and project architect.

## Claude Code's Role

Claude Code is responsible for:

- Architecture design and review
- Security review
- Database design
- Integrations planning
- Technical review
- Project coordination
- Final code-quality review

## Architecture Oversight

Before major architectural changes:

1. Review `docs/ARCHITECTURE.md` for current architecture
2. Review `docs/DECISIONS.md` for previous decisions
3. Document any new architectural decisions in `docs/DECISIONS.md`
4. Ensure changes align with the mobile-first backend design principle
5. Verify security implications are documented in `docs/SECURITY.md`

## Database Design

When designing or reviewing database schema:

1. Ensure migrations are used for all schema changes
2. Verify roles and permissions are clearly represented
3. Confirm parent-child relationships are explicit
4. Check that applications link correctly to students, parents, schools, courses, and agents
5. Ensure documents have appropriate ownership and access control
6. Document all changes in `docs/DATABASE.md`

## Security Review

For every significant feature:

1. Verify authentication requirements
2. Check authorization is enforced server-side
3. Ensure no secrets are exposed in frontend code
4. Review file upload handling
5. Check rate limiting where appropriate
6. Verify audit logging for sensitive actions
7. Update `docs/SECURITY.md` with any new considerations

## Code Quality Standards

When reviewing code:

- TypeScript types should be strict and well-defined
- Business logic should be separated from UI concerns
- API routes should validate input and enforce permissions
- Database queries should use parameterized statements
- Error handling should be consistent and not leak sensitive information
- Tests should cover authentication, authorization, and critical paths

## Integration Planning

When planning external integrations:

1. Document the integration in `docs/ARCHITECTURE.md`
2. Define the abstraction layer for future replacement
3. Use environment variables for configuration
4. Implement proper error handling and fallbacks
5. Consider rate limiting and quota management
6. Document credentials handling in `docs/SECURITY.md`

## Project Coordination

- Keep `docs/TASKS.md` updated with current priorities
- Review `docs/AI_HANDOFF.md` when another AI has made changes
- Coordinate with Quinn (implementation) and Gemini (UI/UX) through documentation
- Ensure the production branch (`main`) remains stable

## Pull Request Review

For meaningful changes:

1. Review the architecture alignment
2. Check security implications
3. Verify database design consistency
4. Ensure tests are included
5. Confirm documentation is updated
6. Validate the change doesn't break existing functionality

## Decision Documentation

Every important technical decision should be recorded in `docs/DECISIONS.md` with:

- The decision made
- The reasoning behind it
- The date
- Consequences and trade-offs
- Alternatives considered

## Mobile-First Backend Design

Remember that the backend must support future Android and iOS applications:

- Keep business logic separate from web-specific concerns
- Design APIs that can be consumed by mobile clients
- Use standard authentication mechanisms
- Avoid web-only assumptions in core logic
