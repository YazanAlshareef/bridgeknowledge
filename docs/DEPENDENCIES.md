# Dependencies

**Last Updated:** 2025-09-23  
**Status:** Pending Installation

---

## Core Dependencies

### Runtime Dependencies

| Package | Purpose | Priority |
|---------|---------|----------|
| `next` | React framework | Required |
| `react` | UI library | Required |
| `react-dom` | React DOM rendering | Required |
| `typescript` | Type safety | Required |

### Authentication (Choose One)

| Option | Package | Notes |
|--------|---------|-------|
| Clerk | `@clerk/nextjs` | Recommended, easiest setup |
| Auth0 | `@auth0/nextjs-auth0` | Enterprise features |
| Supabase | `@supabase/supabase-auth-helpers-nextjs` | Good with Supabase stack |
| NextAuth | `next-auth` | Self-hosted, more control |

### Database & ORM

| Package | Purpose | Priority |
|---------|---------|----------|
| `postgresql` | Database driver | Required |
| **ORM Option A:** | | |
| `prisma` | Database ORM | Recommended |
| `@prisma/client` | Prisma client | Required with Prisma |
| **ORM Option B:** | | |
| `drizzle-orm` | Database ORM | Alternative |
| `drizzle-kit` | Drizzle migrations | Required with Drizzle |

### Styling

| Package | Purpose | Priority |
|---------|---------|----------|
| `tailwindcss` | CSS framework | Required |
| `postcss` | CSS processing | Required |
| `autoprefixer` | CSS vendor prefixes | Required |
| `clsx` | Class name utilities | Recommended |
| `tailwind-merge` | Tailwind class merging | Recommended |

### Component Libraries (Optional)

| Package | Purpose | Priority |
|---------|---------|----------|
| `@radix-ui/react-*` | Headless UI components | Recommended |
| `class-variance-authority` | Component variants | If using shadcn/ui |
| `lucide-react` | Icon library | Recommended |

### Form Handling

| Package | Purpose | Priority |
|---------|---------|----------|
| `react-hook-form` | Form management | Recommended |
| `@hookform/resolvers` | Form validation integration | Required with RHF |
| `zod` | Schema validation | Required |

### State Management

| Package | Purpose | Priority |
|---------|---------|----------|
| `@tanstack/react-query` | Server state management | Recommended |
| `zustand` | Client state management | Optional |

### File Upload

| Package | Purpose | Priority |
|---------|---------|----------|
| `react-dropzone` | File upload UI | Recommended |
| `@aws-sdk/client-s3` | S3 upload (if using AWS) | Conditional |

### Email (Choose One)

| Package | Purpose | Priority |
|---------|---------|----------|
| `resend` | Email delivery | Recommended |
| `@sendgrid/mail` | SendGrid delivery | Alternative |
| `@aws-sdk/client-ses` | SES delivery | If using AWS |

### Utilities

| Package | Purpose | Priority |
|---------|---------|----------|
| `date-fns` | Date manipulation | Recommended |
| `uuid` | UUID generation | Recommended |
| `nuqs` | URL query state | Optional |

---

## Development Dependencies

### Testing

| Package | Purpose | Priority |
|---------|---------|----------|
| `jest` | Unit testing | Required |
| `@testing-library/react` | React component testing | Required |
| `@testing-library/jest-dom` | Jest matchers | Required |
| `@playwright/test` | E2E testing | Required |
| `@types/jest` | Jest types | Required |

### Code Quality

| Package | Purpose | Priority |
|---------|---------|----------|
| `eslint` | Linting | Required |
| `eslint-config-next` | Next.js ESLint config | Required |
| `eslint-plugin-react` | React linting | Required |
| `eslint-plugin-react-hooks` | Hooks linting | Required |
| `prettier` | Code formatting | Required |
| `prettier-plugin-tailwindcss` | Tailwind formatting | Recommended |
| `@types/node` | Node.js types | Required |
| `@types/react` | React types | Required |
| `@types/react-dom` | React DOM types | Required |

### Database Development

| Package | Purpose | Priority |
|---------|---------|----------|
| `prisma` | Database schema/migrations | If using Prisma |
| `drizzle-kit` | Drizzle migrations | If using Drizzle |

---

## Installation Commands

### Base Installation

```bash
npx create-next-app@latest bridgeknowledge --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"
cd bridgeknowledge
```

### Additional Core Packages

```bash
npm install zod react-hook-form @hookform/resolvers
npm install @tanstack/react-query
npm install date-fns uuid
npm install clsx tailwind-merge
```

### Authentication (Choose One)

```bash
# Clerk (recommended)
npm install @clerk/nextjs

# OR Auth0
npm install @auth0/nextjs-auth0

# OR Supabase
npm install @supabase/supabase-js @supabase/auth-helpers-nextjs

# OR NextAuth
npm install next-auth
```

### Database (Choose One)

```bash
# Prisma (recommended)
npm install prisma @prisma/client
npx prisma init

# OR Drizzle
npm install drizzle-orm postgres
npm install -D drizzle-kit
```

### Component Library (Optional)

```bash
# Radix UI primitives
npm install @radix-ui/react-dialog @radix-ui/react-dropdown-menu @radix-ui/react-select

# Icons
npm install lucide-react

# OR shadcn/ui (after base setup)
npx shadcn-ui@latest init
```

### Dev Dependencies

```bash
npm install -D @types/node @types/react @types/react-dom
npm install -D jest @testing-library/react @testing-library/jest-dom @types/jest
npm install -D @playwright/test
npm install -D prettier prettier-plugin-tailwindcss
```

---

## package.json Scripts

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "lint:fix": "next lint --fix",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "typecheck": "tsc --noEmit",
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage",
    "test:e2e": "playwright test",
    "db:generate": "prisma generate",
    "db:push": "prisma db push",
    "db:migrate": "prisma migrate dev",
    "db:seed": "prisma db seed",
    "db:studio": "prisma studio"
  }
}
```

---

## Peer Dependency Notes

- React 18+ required by Next.js 14+
- Node.js 18.17+ required
- PostgreSQL 14+ recommended

---

## Version Compatibility Matrix

| Package | Min Version | Notes |
|---------|-------------|-------|
| Next.js | 14.0.0 | App Router |
| React | 18.2.0 | Server Components |
| TypeScript | 5.0.0 | Latest features |
| Tailwind CSS | 3.3.0 | Modern features |
| Prisma | 5.0.0 | Performance improvements |

---

## Optional Future Dependencies

| Package | Purpose | When Needed |
|---------|---------|-------------|
| `stripe` | Payment processing | Payment feature |
| `twilio` | SMS notifications | SMS feature |
| `@aws-sdk/*` | AWS services | AWS integration |
| `redis` | Caching/sessions | Multi-instance deployment |
| `winston` | Logging | Production monitoring |
| `@sentry/nextjs` | Error tracking | Production error monitoring |

---

## Dependency Update Strategy

1. **Weekly:** Check for minor/patch updates
2. **Monthly:** Review major updates for breaking changes
3. **Before releases:** Ensure all dependencies are stable
4. **Security alerts:** Address immediately via Dependabot

Use `npm outdated` to check for updates.
Use `npm audit` to check for vulnerabilities.
