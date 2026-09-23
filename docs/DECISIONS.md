# Decisions Log

**Purpose:** Record important technical and product decisions for Bridge Knowledge.

---

## Decision Format

Each decision should include:
- **Decision:** What was decided
- **Reason:** Why this decision was made
- **Date:** When the decision was made
- **Consequences:** Trade-offs and implications
- **Alternatives Considered:** Other options that were evaluated

---

## Decisions

### 1. Documentation-First Bootstrap Approach

**Decision:** Create comprehensive documentation and collaboration files before writing application code.

**Reason:** 
- Multiple AIs are collaborating on this project
- Clear instructions prevent context loss between AI sessions
- Establishes shared understanding of project goals and constraints
- Reduces risk of conflicting implementations

**Date:** 2025-09-23

**Consequences:**
- Initial setup takes longer
- Documentation must be maintained as project evolves
- New contributors (human or AI) can onboard quickly

**Alternatives Considered:**
- Jump directly into coding and document later
- Use only README.md for all documentation

---

### 2. Technology Stack Recommendation

**Decision:** Recommend Next.js + TypeScript + Tailwind CSS + PostgreSQL as the default technology stack.

**Reason:**
- Next.js provides excellent developer experience and production performance
- TypeScript enables type safety, crucial for multi-AI collaboration
- Tailwind CSS enables rapid UI development with consistency
- PostgreSQL is robust and handles complex relationships well
- Stack supports future mobile app development (API-first backend)

**Date:** 2025-09-23

**Consequences:**
- Requires Node.js environment
- Team must be familiar with React/Next.js patterns
- Database migrations managed through ORM

**Alternatives Considered:**
- Django/Python backend with React frontend
- Ruby on Rails with Hotwire
- SvelteKit instead of Next.js
- MongoDB instead of PostgreSQL

---

### 3. Managed Authentication Provider

**Decision:** Use a managed authentication provider rather than building custom authentication.

**Reason:**
- Security-critical functionality best handled by specialists
- Reduces development time significantly
- Built-in features (password reset, MFA, OAuth) work out of the box
- Compliance handled by provider

**Date:** 2025-09-23

**Consequences:**
- Ongoing cost for the service
- Vendor lock-in for authentication logic
- Must abstract auth provider for potential future migration

**Alternatives Considered:**
- Build custom authentication with bcrypt/sessions
- Use Auth0
- Use Clerk
- Use Supabase Auth
- Use AWS Cognito

---

### 4. Role-Based Access Control (RBAC)

**Decision:** Implement role-based access control with five roles: Student, Parent, School, Agent, Admin.

**Reason:**
- Matches business requirements clearly
- Easy to understand and implement
- Scales well for foreseeable future needs
- Admin role kept separate from public registration

**Date:** 2025-09-23

**Consequences:**
- Authorization checks required at multiple layers
- Database queries must respect role boundaries
- UI must adapt based on user role

**Alternatives Considered:**
- Permission-based access control (more granular)
- Attribute-based access control (ABAC)
- Single role per user vs. multiple roles per user

---

### 5. Journey Stage Tracking

**Decision:** Track user progress through explicit journey stages (Discovery → Application → Acceptance → Visa → Accommodation → Flight → Pre-departure → Arrival → Study).

**Reason:**
- Core differentiator from simple school directories
- Enables targeted support at each stage
- Provides clear UX for users to understand their progress
- Foundation for future automation and notifications

**Date:** 2025-09-23

**Consequences:**
- Additional database tables for journey tracking
- Business logic to manage stage transitions
- UI components to display journey progress

**Alternatives Considered:**
- Simple status field on applications
- Event-sourcing approach for journey tracking
- Separate workflow engine

---

### 6. Mock Data for External Integrations

**Decision:** Initial version uses realistic mock data and simulated workflows for external integrations (flights, visas, etc.).

**Reason:**
- Faster time to market
- Reduces initial complexity
- Allows testing core functionality without external dependencies
- Architecture designed to add real integrations later

**Date:** 2025-09-23

**Consequences:**
- Some features feel simulated initially
- Need to design integration interfaces carefully from the start
- Must plan migration path from mock to real data

**Alternatives Considered:**
- Integrate all external services from the start
- Partner with specific providers before launch
- User-facing disclaimers that features are coming soon

---

### 7. Mobile-First Backend Design

**Decision:** Design backend APIs to support future mobile applications, keeping business logic separate from web-specific concerns.

**Reason:**
- Mobile apps are planned for the future
- Rebuilding backend for mobile would be costly
- Clean separation improves maintainability
- Enables potential third-party integrations

**Date:** 2025-09-23

**Consequences:**
- Slightly more abstraction in backend code
- API responses must be mobile-friendly (payload size, pagination)
- Authentication must support both web and mobile flows

**Alternatives Considered:**
- Build web-only first, refactor for mobile later
- Build native mobile apps simultaneously
- Use React Native for immediate mobile support

---

### 8. PostgreSQL Row-Level Security

**Decision:** Use PostgreSQL Row-Level Security (RLS) policies in addition to application-layer authorization.

**Reason:**
- Defense in depth for security
- Prevents accidental data leaks from application bugs
- Database enforces access control regardless of query source
- Particularly important with multiple AI contributors

**Date:** 2025-09-23

**Consequences:**
- More complex database setup
- RLS policies must be maintained alongside application code
- Slight performance overhead

**Alternatives Considered:**
- Application-layer authorization only
- Database views for each access pattern
- Stored procedures for data access

---

## Pending Decisions

| Topic | Options | Priority | Owner |
|-------|---------|----------|-------|
| Authentication provider | Clerk vs. Auth0 vs. Supabase Auth | High | Claude Code |
| ORM selection | Prisma vs. Drizzle | High | Quinn |
| File storage | AWS S3 vs. Supabase Storage vs. Vercel Blob | Medium | Claude Code |
| Hosting platform | Vercel vs. AWS vs. Railway | Medium | Human Developer |
| Component library | shadcn/ui vs. Mantine vs. custom | Medium | Google AI Studio |
| Email provider | SendGrid vs. Resend vs. AWS SES | Low | TBD |

---

## Decision Review Process

Decisions should be reviewed:
- When new information becomes available
- When consequences differ from expectations
- At major project milestones
- When team composition changes

To propose changing a decision:
1. Document the issue with current decision
2. Propose alternative
3. Discuss trade-offs
4. Update this document with new decision and rationale
