# Bridge Knowledge - Project Documentation

## Product Vision

Bridge Knowledge is a modern platform for people in the GCC who want to study English through English language colleges and language schools.

## Target Audience

- GCC students
- Parents in the GCC
- Foreign residents living in the GCC
- Parents arranging English education for their children
- Students who want to study English inside or outside Saudi Arabia

## Product Positioning

The product is **not** intended to be a simple directory of language schools.

The long-term vision is to manage the user's **entire journey** from discovery through studying.

## User Journey

The complete journey includes:

1. **Discover** - Choose destination, choose city, discover English schools
2. **Compare** - Compare schools, select course
3. **Apply** - Submit application, receive application updates
4. **Acceptance** - Receive acceptance, communicate with platform/school
5. **Visa** - Complete visa support
6. **Accommodation** - Arrange accommodation
7. **Flight** - Arrange flights
8. **Pre-departure** - Prepare for departure
9. **Arrival** - Arrive at destination
10. **Study** - Begin studying

The first version should be functional but does not require real integrations with every external provider. Realistic seeded data and simulated workflows may be used where external integrations do not yet exist.

The architecture must make it possible to add real integrations later without rebuilding the platform.

## Core User Types

The platform supports four main account types:

1. **Student** - The person who will study English
2. **Parent / Guardian** - Parent or guardian arranging education for their child
3. **Language School** - Educational institution offering English courses
4. **Agent / Advisor** - Educational consultant helping students

Additionally, there is a private internal **Admin** role for platform management. Admins should not appear as a normal public registration option.

Different roles must have different permissions. Authorization must be enforced server-side. The frontend must never be trusted as the security boundary.

## Initial Product Features

The initial working product should eventually support:

### Public Features
- Public homepage
- School search
- City filtering
- Country filtering
- Price filtering
- Course filtering
- Duration filtering
- School comparison
- School shortlisting

### Authentication & Accounts
- Account creation
- Login
- Student profiles
- Parent profiles
- Parent-to-child relationships
- School profiles

### Application Management
- Course information
- Applications
- Application status
- Documents
- Journey tracking

### Dashboards
- Agent dashboard
- School dashboard
- Admin dashboard

### Commercial Features
- Promotional codes
- Family discounts

### Communication
- Messaging
- Application updates

## Application Workflow

The application workflow should be simple at first. Do not collect excessive personal information during the first application step. Additional information can be collected later when required.

## Technology Principles

- Modern web application (initially)
- Designed with future Android and iOS applications in mind
- Business logic separated from UI concerns
- Backend APIs reusable by mobile clients
- PostgreSQL database
- Managed authentication
- Managed file storage
- Server-side API/business logic

See `ARCHITECTURE.md` for detailed technical architecture.

## Long-term Vision

While the first version uses realistic mock data for some features, the architecture should represent the complete journey. External integrations (flights, visas, etc.) can be added incrementally without rebuilding the platform.

## Ownership

This project is owned and coordinated by the human developer. GitHub is the source of truth for the project.
