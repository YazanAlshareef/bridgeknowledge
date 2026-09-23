# Testing Documentation

**Last Updated:** 2025-09-23  
**Status:** Initial - Pending Implementation

---

## Overview

This document describes the testing strategy for Bridge Knowledge. Testing ensures code quality, prevents regressions, and verifies that security requirements are met.

---

## Testing Pyramid

```
        /\
       /  \      E2E Tests (Playwright)
      /----\     Critical user journeys
     /      \    
    /--------\   Integration Tests (Jest)
   /          \  API routes, database interactions
  /------------\ 
 /              \ Unit Tests (Jest + React Testing Library)
/________________\ Services, utilities, components
```

---

## Test Types

### Unit Tests

**Purpose:** Verify individual functions, components, and modules work correctly in isolation.

**Tools:** Jest, React Testing Library

**Coverage Targets:**
- Utility functions: 100%
- Service layer: 80%+
- React components: 80%+
- API route handlers: 80%+

**Examples:**
- Input validation functions
- Date formatting utilities
- Authorization logic
- UI component rendering
- Form validation

### Integration Tests

**Purpose:** Verify that multiple components work together correctly.

**Tools:** Jest, Supertest (for API testing)

**Coverage Areas:**
- API routes with database
- Authentication flows
- Authorization checks
- File upload handling
- Database transactions

**Examples:**
- User registration → profile creation
- Application submission → status update
- Document upload → access control verification
- Parent-child relationship → permission verification

### End-to-End (E2E) Tests

**Purpose:** Verify complete user journeys work as expected.

**Tools:** Playwright

**Critical Journeys:**
1. Student registration → login → browse schools → submit application → view status
2. Parent registration → link child → submit application on behalf → track progress
3. School registration → create courses → receive applications → update status
4. Admin login → manage users → configure system

**Browser Coverage:**
- Chrome (primary)
- Firefox (secondary)
- Safari (secondary)
- Mobile viewport (responsive testing)

---

## Security Tests

### Authentication Tests

- [ ] Login with valid credentials succeeds
- [ ] Login with invalid credentials fails
- [ ] Session expires after timeout
- [ ] Logout invalidates session
- [ ] Password reset flow works
- [ ] MFA enforcement for admin accounts

### Authorization Tests

- [ ] Students can only access their own data
- [ ] Parents can access linked children's data
- [ ] Schools can only see applications to their courses
- [ ] Agents can only see assigned students
- [ ] Admins have full access
- [ ] Unauthenticated users cannot access protected routes
- [ ] Role escalation attempts are blocked

### Input Validation Tests

- [ ] SQL injection attempts are blocked
- [ ] XSS attempts are sanitized
- [ ] File upload type validation works
- [ ] File size limits enforced
- [ ] Rate limiting triggers appropriately

### Data Access Tests

- [ ] Row-level security policies work
- [ ] Private documents require authorization
- [ ] Signed URLs expire correctly
- [ ] Audit logs capture sensitive operations

---

## Manual Testing Requirements

### Pre-Release Checklist

Before each release, manually verify:

#### Public Pages
- [ ] Homepage renders correctly
- [ ] School listing page loads
- [ ] School detail page shows correct information
- [ ] Search and filtering work
- [ ] Responsive design on mobile/tablet

#### Authentication
- [ ] Registration flow completes successfully
- [ ] Email verification works
- [ ] Login/logout works
- [ ] Password reset works
- [ ] Session persistence works

#### Student Experience
- [ ] Student profile creation
- [ ] Browse schools by country/city
- [ ] Filter by price, duration, level
- [ ] View course details
- [ ] Submit application
- [ ] Upload documents
- [ ] View application status
- [ ] Track journey progress

#### Parent Experience
- [ ] Parent profile creation
- [ ] Link child account
- [ ] View child's applications
- [ ] Submit application on behalf of child
- [ ] Receive notifications

#### School Experience
- [ ] School profile setup
- [ ] Create and manage courses
- [ ] View incoming applications
- [ ] Update application status
- [ ] Communicate with applicants

#### Agent Experience
- [ ] Agent profile setup
- [ ] View assigned students
- [ ] Assist with applications
- [ ] Communicate with students/schools

#### Admin Experience
- [ ] Admin dashboard access
- [ ] User management
- [ ] School verification
- [ ] System configuration
- [ ] View audit logs

---

## Test Configuration

### Jest Configuration

```javascript
// jest.config.js
module.exports = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  testPathIgnorePatterns: ['/node_modules/', '/e2e/'],
  coverageDirectory: 'coverage',
  collectCoverageFrom: [
    'lib/**/*.{ts,tsx}',
    'components/**/*.{ts,tsx}',
    'app/**/*.{ts,tsx}',
    '!app/**/*.page.tsx',
    '!**/*.d.ts',
  ],
};
```

### Playwright Configuration

```typescript
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  use: {
    baseURL: 'http://localhost:3000',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
    { name: 'Mobile Chrome', use: { ...devices['Pixel 5'] } },
    { name: 'Mobile Safari', use: { ...devices['iPhone 12'] } },
  ],
});
```

---

## CI/CD Integration

### GitHub Actions Workflow

```yaml
# .github/workflows/test.yml
name: Tests

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run lint

  typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run typecheck

  unit-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run test:unit -- --coverage
      - name: Upload coverage
        uses: codecov/codecov-action@v3

  e2e-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - name: Install Playwright browsers
        run: npx playwright install --with-deps
      - name: Start server
        run: npm run dev &
      - name: Run E2E tests
        run: npm run test:e2e
```

---

## Test Data

### Seed Data for Testing

Test data should include:

- Sample users for each role
- Sample schools in multiple countries
- Sample courses with various attributes
- Sample applications in different states
- Sample parent-child relationships
- Sample agent-student assignments
- Sample promotional codes

### Test Data Guidelines

- Never use real personal information
- Use realistic but fake data
- Include edge cases (empty states, maximum values)
- Reset test data between test runs
- Use transactions for test isolation

---

## Coverage Requirements

### Minimum Coverage Thresholds

| Category | Minimum Coverage |
|----------|-----------------|
| Statements | 80% |
| Branches | 75% |
| Functions | 80% |
| Lines | 80% |

### Critical Paths (Must Be Tested)

- Authentication flow
- Authorization checks
- Application submission
- Document upload/access
- Payment processing (when implemented)
- Admin actions

---

## Performance Testing

### Load Testing

- Homepage: < 2 seconds load time
- School listing: < 3 seconds with filters
- Application submission: < 2 seconds
- Dashboard: < 3 seconds

### Stress Testing

Before major releases:

- Simulate 100 concurrent users
- Simulate 1000 concurrent users (peak load target)
- Identify bottlenecks
- Verify graceful degradation

---

## Accessibility Testing

### Automated Tests

- axe-core integration with Playwright
- Color contrast verification
- Keyboard navigation testing
- Screen reader compatibility checks

### Manual Tests

- Navigate entire site with keyboard only
- Test with screen reader (NVDA/VoiceOver)
- Verify focus indicators
- Check skip links

---

## Open Questions

1. Specific test coverage reporting tool (Codecov vs. alternatives)
2. Visual regression testing inclusion (Percy, Chromatic)
3. Load testing tool selection (k6, Artillery)
4. Whether to include contract testing for APIs

These will be decided during implementation and documented in `DECISIONS.md`.
