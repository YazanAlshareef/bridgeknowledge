# Architecture

**Last Updated:** 2025-09-23  
**Status:** Initial - Pending Implementation

---

## Overview

This document describes the technical architecture of Bridge Knowledge. The architecture is designed to support future mobile applications (Android and iOS) by keeping business logic separate from web-specific concerns.

---

## Technology Stack

### Recommended Stack (Pending Final Decision)

| Layer | Technology | Purpose |
|-------|------------|---------|
| Frontend Framework | Next.js 14+ | React-based web framework with App Router |
| Language | TypeScript | Type-safe development |
| Styling | Tailwind CSS | Utility-first CSS framework |
| Backend API | Next.js API Routes / Server Actions | Server-side business logic |
| Database | PostgreSQL | Relational database |
| ORM | Prisma or Drizzle | Type-safe database access |
| Authentication | Managed provider (e.g., Clerk, Auth0, Supabase Auth) | User authentication and sessions |
| File Storage | Managed provider (e.g., AWS S3, Supabase Storage) | Document and image storage |
| Testing | Jest + React Testing Library + Playwright | Unit, integration, and E2E tests |
| CI/CD | GitHub Actions | Automated testing and deployment |

### Decision Rationale

- **Next.js:** Provides server-side rendering, API routes, and a well-defined project structure. App Router supports both server and client components clearly.
- **TypeScript:** Essential for maintainability, especially with multiple AIs collaborating.
- **Tailwind CSS:** Enables rapid UI development while maintaining consistency through configuration.
- **PostgreSQL:** Robust, well-supported relational database suitable for complex relationships (students, parents, schools, applications).
- **Managed Authentication:** Reduces security risk and development time.
- **Managed File Storage:** Simplifies secure document handling.

---

## Application Architecture

### High-Level Structure

```
┌─────────────────────────────────────────────────────────┐
│                      Client Layer                        │
│  ┌─────────────────┐  ┌─────────────────┐               │
│  │   Web Browser   │  │  Mobile App     │  (future)     │
│  │   (Next.js)     │  │  (React Native) │               │
│  └────────┬────────┘  └────────┬────────┘               │
└───────────┼─────────────────────┼────────────────────────┘
            │                     │
            │         HTTPS / JSON API
            │                     │
└───────────┼─────────────────────┼────────────────────────┘
            │                     │
┌───────────▼─────────────────────▼────────────────────────┐
│                   API Layer                               │
│  ┌─────────────────────────────────────────────────┐     │
│  │           Next.js API Routes                    │     │
│  │  - Authentication endpoints                     │     │
│  │  - School search & filtering                    │     │
│  │  - Application management                       │     │
│  │  - Document upload                              │     │
│  │  - Messaging                                    │     │
│  │  - Admin functions                              │     │
│  └─────────────────────────────────────────────────┘     │
└───────────┬───────────────────────────────────────────────┘
            │
┌───────────▼───────────────────────────────────────────────┐
│                Business Logic Layer                        │
│  - Service modules (server-side only)                     │
│  - Authorization checks                                   │
│  - Data validation                                        │
│  - Workflow orchestration                                 │
└───────────┬───────────────────────────────────────────────┘
            │
┌───────────▼───────────────────────────────────────────────┐
│                  Data Access Layer                         │
│  - ORM (Prisma/Drizzle)                                   │
│  - Repository pattern                                     │
│  - Query optimization                                     │
└───────────┬───────────────────────────────────────────────┘
            │
┌───────────▼───────────────────────────────────────────────┐
│                    Database                                │
│  - PostgreSQL                                             │
│  - Tables: users, profiles, schools, courses,             │
│    applications, documents, messages, etc.                │
└───────────────────────────────────────────────────────────┘
```

### Directory Structure (Proposed)

```
bridgeknowledge/
├── app/                          # Next.js App Router
│   ├── (public)/                 # Public pages
│   │   ├── page.tsx              # Homepage
│   │   ├── schools/              # School browsing
│   │   └── auth/                 # Authentication pages
│   ├── (dashboard)/              # Protected dashboard areas
│   │   ├── student/              # Student dashboard
│   │   ├── parent/               # Parent dashboard
│   │   ├── school/               # School dashboard
│   │   ├── agent/                # Agent dashboard
│   │   └── admin/                # Admin dashboard
│   ├── api/                      # API routes
│   │   ├── auth/                 # Authentication APIs
│   │   ├── schools/              # School APIs
│   │   ├── applications/         # Application APIs
│   │   └── ...
│   ├── layout.tsx
│   └── globals.css
├── components/                   # Reusable UI components
│   ├── ui/                       # Base UI components
│   ├── forms/                    # Form components
│   ├── schools/                  # School-related components
│   └── ...
├── lib/                          # Core libraries and utilities
│   ├── auth/                     # Authentication logic
│   ├── db/                       # Database client and queries
│   ├── services/                 # Business logic services
│   ├── validators/               # Input validation schemas
│   └── utils/                    # Utility functions
├── hooks/                        # React hooks
├── types/                        # TypeScript type definitions
├── public/                       # Static assets
├── tests/                        # Test files
├── docs/                         # Documentation
├── .env.example                  # Environment variable template
├── .eslintrc.json                # ESLint configuration
├── .prettierrc                   # Prettier configuration
├── tailwind.config.ts            # Tailwind configuration
├── tsconfig.json                 # TypeScript configuration
├── jest.config.js                # Jest configuration
├── playwright.config.ts          # Playwright configuration
└── package.json
```

---

## Frontend Architecture

### Component Hierarchy

1. **Layout Components** - Page layouts, navigation, footer
2. **Page Components** - Route-level components
3. **Feature Components** - Domain-specific components (schools, applications)
4. **UI Components** - Reusable presentational components (buttons, inputs, cards)

### State Management

- **Server State:** Use React Server Components where possible, TanStack Query for client-side caching
- **Client State:** React Context for auth state, Zustand or similar for complex client state
- **Form State:** React Hook Form with Zod validation

### Styling Approach

- Tailwind CSS for utility classes
- Component variants defined in configuration
- Consistent spacing, colors, typography through design tokens

---

## Backend Architecture

### API Design

- RESTful API patterns via Next.js API routes
- JSON request/response format
- Consistent error response structure
- Proper HTTP status codes
- Rate limiting on sensitive endpoints

### Business Logic Organization

- Services contain business logic (not API routes)
- Each service handles one domain (Auth, Schools, Applications, etc.)
- Services enforce authorization checks
- Services use repositories for data access

### Validation

- Input validation using Zod schemas
- Validation at API boundary
- Type-safe data flow from API to database

---

## Database Architecture

See `DATABASE.md` for detailed schema documentation.

### Key Entities (Preliminary)

- **users** - Authentication and base user data
- **profiles** - Role-specific profile data (student, parent, school, agent)
- **schools** - Language school information
- **courses** - Courses offered by schools
- **applications** - Student applications to schools/courses
- **documents** - Uploaded documents with access control
- **messages** - Communication between users
- **journey_stages** - Tracking user journey progress
- **promo_codes** - Promotional codes and discounts
- **parent_child_relationships** - Linking parents to students

### Security Policies

- Row-level security where supported
- All queries parameterized
- Audit logging for sensitive operations

---

## Authentication

### Approach

Using a managed authentication provider (specific provider TBD based on requirements):

- Email/password authentication
- OAuth providers (Google, Apple) optional
- Session management handled by provider
- Role-based access control

### Session Handling

- Secure HTTP-only cookies
- Short-lived access tokens
- Refresh token rotation
- Server-side session validation

---

## Authorization

### Role-Based Access Control (RBAC)

| Role | Permissions |
|------|-------------|
| Student | View own profile, browse schools, submit applications, view own applications, upload own documents |
| Parent | View own profile, manage linked children, view children's applications, submit applications on behalf of children |
| School | View own school profile, manage own courses, view applications to own school, update application status |
| Agent | View assigned students, assist with applications, communicate with students and schools |
| Admin | Full platform access, user management, system configuration |

### Enforcement

- Authorization enforced in service layer
- Never trust frontend permissions
- Every API call validates user role and ownership

---

## File Storage

### Strategy

- Managed storage service (AWS S3, Supabase Storage, etc.)
- Private bucket for sensitive documents
- Public bucket for non-sensitive images
- Signed URLs for private file access
- File type and size validation

### Document Types

- **Public:** School logos, course images
- **Private:** Passports, visa documents, acceptance letters

---

## API Structure

### Endpoint Categories

1. **Authentication:** `/api/auth/*`
2. **Schools:** `/api/schools/*`
3. **Courses:** `/api/courses/*`
4. **Applications:** `/api/applications/*`
5. **Documents:** `/api/documents/*`
6. **Messages:** `/api/messages/*`
7. **Users:** `/api/users/*`
8. **Admin:** `/api/admin/*`

### Response Format

```typescript
// Success
{
  data: T,
  meta?: { pagination?: {...} }
}

// Error
{
  error: {
    code: string,
    message: string,
    details?: Record<string, string[]>
  }
}
```

---

## Integrations

### Current (Planned)

None in initial version. Using mock/simulated data.

### Future Integration Points

- Payment processors (Stripe, HyperPay)
- Email delivery (SendGrid, Resend)
- SMS notifications (Twilio)
- Flight booking APIs
- Visa processing services
- Accommodation providers

### Integration Architecture

- Adapter pattern for external services
- Interface definitions for each integration type
- Environment-based configuration
- Graceful degradation when services unavailable

---

## Deployment Architecture

### Environments

- **Development:** Local development
- **Staging:** Pre-production testing
- **Production:** Live application

### Hosting Options (TBD)

- Vercel (natural fit for Next.js)
- AWS (more control)
- Other cloud providers

### CI/CD Pipeline

- GitHub Actions for automated testing
- Preview deployments for pull requests
- Protected main branch
- Manual approval for production deployments

---

## Mobile Considerations

### API Design for Mobile

- Versioned APIs (`/api/v1/*`)
- Stateless authentication (JWT)
- Pagination on list endpoints
- Optimized payload sizes

### Shared Logic

- Business logic in services (not web-specific)
- Validation schemas reusable
- Type definitions shared

---

## Decisions Log

See `DECISIONS.md` for detailed decision history.

| Date | Decision | Status |
|------|----------|--------|
| 2025-09-23 | Documentation-first bootstrap | Completed |
| 2025-09-23 | Next.js + TypeScript + Tailwind recommended | Pending confirmation |

---

## Open Questions

1. Specific authentication provider selection
2. Specific file storage provider selection
3. ORM choice (Prisma vs. Drizzle)
4. Hosting platform selection
5. Email/SMS provider selection

These will be decided during implementation and documented in `DECISIONS.md`.
