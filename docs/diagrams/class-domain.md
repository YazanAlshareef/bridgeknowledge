# Class diagram: the core domain types

_The types the services in this repo build on: who is acting, what can go wrong, how a quote is priced, what an application looks like, and four of the services. Drawn from the code at `8fc2357` (`main`), not from the other documents._

```mermaid
classDiagram
  class Actor {
    <<union>>
    kind: anonymous
    kind: user
    kind: system (reason: string)
  }
  class AuthenticatedActor {
    kind: user
    userId: string
    role: UserRole
    schoolIds: readonly string[]
    guardedStudentIds: readonly string[]
  }
  class UserRole {
    <<enumeration>>
    student
    parent
    school
    agent
    admin
  }
  class AppError {
    code: AppErrorCode
    publicMessage: string
    details?: unknown
  }
  class AppErrorCode {
    <<enumeration>>
    unauthenticated
    forbidden
    not_found
    validation_failed
    conflict
    rate_limited
    payload_too_large
    unavailable
    internal
  }
  class QuoteError {
    code: QuoteErrorCode
    minWeeks: number or null
    maxWeeks: number or null
  }
  class QuoteErrorCode {
    <<enumeration>>
    weeks_required
    weeks_not_integer
    weeks_out_of_range
    amount_invalid
    unit_unsupported
    limits_invalid
    overflow
  }
  class QuoteInput {
    priceAmountMinor: number
    priceCurrency: string
    priceUnit: PriceUnit
    enrolmentFeeMinor: number
    enrolmentFeePublished?: boolean
    weeks: number or null
    minWeeks: number
    maxWeeks: number or null
    priceBasis?: PriceBasis or null
    priceTiers?: fromWeeks and priceMinor pairs
  }
  class Quote {
    tuitionMinor: number
    enrolmentFeeMinor: number
    totalMinor: number
    currency: string
    weeks: number or null
    priceUnit: PriceUnit
    indicative: boolean
    enrolmentFeePublished: boolean
  }
  class PriceUnit {
    <<enumeration>>
    per_week
    per_course
    per_night
  }
  class PriceBasis {
    <<enumeration>>
    exact
    from
    estimate
  }
  class ApplicationStatus {
    <<enumeration>>
    draft
    submitted
    under_review
    awaiting_documents
    conditional_offer
    offer_issued
    offer_accepted
    payment_pending
    confirmed
    enrolled
    rejected
    withdrawn
    cancelled
  }
  class JourneyStage {
    <<enumeration>>
    discovery
    application
    acceptance
    visa
    accommodation
    flight
    pre_departure
    arrival
    study
  }
  class JourneyStepStatus {
    <<enumeration>>
    not_started
    in_progress
    blocked
    complete
    not_applicable
  }
  class JourneyStep {
    stage: JourneyStage
    status: JourneyStepStatus
    note: string or null
    completedAt: Date or null
  }
  class ApplicationSummary {
    id: string
    reference: string
    status: ApplicationStatus
    currentStage: JourneyStage
    durationWeeks: number or null
    quotedTotalMinor: number or null
    quotedCurrency: string or null
    school, city, country, course, student
  }
  class ApplicationDetail {
    accommodation: id and name or null
    journey: JourneyStep[]
    history: from, to, note, createdAt
  }
  class ApplicationService {
    create()
    listForActor()
    listForSchool()
    listForStudent()
    getById()
    transition()
    setJourneyStep()
  }
  class AuthService {
    register()
    signIn()
    actorFromCarriers()
    actorFromToken()
    signOut()
    signOutEverywhere()
  }
  class SchoolSearchService {
    search()
    byIds()
    getBySlug()
    getCourse()
  }
  class ShortlistService {
    list()
    add()
    remove()
    compare()
    countSavedSchools()
    contains()
  }

  Actor --> AuthenticatedActor : the user member
  AuthenticatedActor --> UserRole : role
  AppError --> AppErrorCode : code
  QuoteError --> QuoteErrorCode : code
  QuoteInput --> PriceUnit
  QuoteInput --> PriceBasis
  QuoteInput ..> Quote : computeQuote returns
  Quote --> PriceUnit
  ApplicationSummary --> ApplicationStatus : status
  ApplicationSummary --> JourneyStage : currentStage
  ApplicationDetail --|> ApplicationSummary : extends
  ApplicationDetail *-- JourneyStep : journey
  JourneyStep --> JourneyStage
  JourneyStep --> JourneyStepStatus
  ApplicationService ..> Actor : first argument
  ApplicationService ..> ApplicationDetail : create, getById, transition, setJourneyStep
  ApplicationService ..> ApplicationSummary : the list methods
  ApplicationService ..> QuoteError : create catches it
  ApplicationService ..> AppError : throws
  AuthService ..> Actor : actorFromCarriers and actorFromToken return it
  SchoolSearchService ..> Actor : first argument
  ShortlistService ..> Actor : first argument
```

## How to read it

- **`Actor` is a union, not a class.** It has three shapes, told apart by `kind`: `anonymous` (nobody signed in), `user` (carries `role`, `schoolIds` and `guardedStudentIds`) and `system` (a trusted internal caller with a `reason`). Only the `user` shape has a name in the code, `AuthenticatedActor`; the other two are drawn as lines inside the union box.
- **`<<enumeration>>` boxes are TypeScript string unions** built from `as const` arrays (`USER_ROLES`, `APPLICATION_STATUSES`, `JOURNEY_STAGES`, `JOURNEY_STEP_STATUSES`, `PRICE_UNITS`, `PRICE_BASES`) or written out as a type (`AppErrorCode`, `QuoteErrorCode`). The values listed are the ones in the code.
- **Two error types, two jobs.** `QuoteError` comes from the pure `computeQuote` function. `ApplicationService.create` catches it and turns it into an `AppError` through its private `quoteFailure`: `unit_unsupported` and `limits_invalid` become `internal`, any other code becomes `validation_failed`.
- **Price unit has three values but a quote accepts two.** `computeQuote` throws `unit_unsupported` for anything other than `per_week` and `per_course`, so `per_night` cannot be quoted.
- **Methods are public ones, names only.** In `ApplicationService`, `SchoolSearchService` and `ShortlistService` every public method takes an `Actor` as its first parameter (read in each signature); the diagram shows that once per service. `AuthService` is different: `register`, `signIn`, `signOut` and `signOutEverywhere` take no `Actor`, and `actorFromCarriers` and `actorFromToken` return one instead. Private helpers are left out.
- **Money is integer minor units** (`...Minor` fields), with the currency as a separate code.

### Left out

- Public methods only: private methods (for example `stageForStatus`, `assertAccess`, `quoteFailure`, `issueSession`) are not drawn.
- Not drawn: `SignedInSession` (what `register` and `signIn` return), `SchoolSearchResult`, `SchoolDetailResult`, `CourseDetailResult`, `ShortlistEntry`, `UserStatus` and the other enumerations in `enums.ts`, the helper functions in `context.ts` (`requireUser`, `requireRole`, `canAccessStudent` and the rest) and the other 33 `*.service.ts` files under `src/server/services/`.
- `ApplicationSummary` shows only some of its fields; its nested `school`, `city`, `country`, `course` and `student` objects are collapsed into one line.
- Method parameters and return types are not shown, except where an arrow names the type returned or taken.

## Drawn from

| Box or group                                                         | Source file                                    | Name                                                                            |
| -------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------- |
| `Actor`, `AuthenticatedActor`                                        | `src/server/auth/context.ts`                   | `Actor`, `AuthenticatedActor`                                                   |
| `UserRole`, `ApplicationStatus`, `JourneyStage`, `JourneyStepStatus` | `src/server/domain/enums.ts`                   | `USER_ROLES`, `APPLICATION_STATUSES`, `JOURNEY_STAGES`, `JOURNEY_STEP_STATUSES` |
| `PriceUnit`                                                          | `src/server/domain/enums.ts`                   | `PRICE_UNITS`                                                                   |
| `PriceBasis`                                                         | `src/server/domain/catalogue.ts`               | `PRICE_BASES`                                                                   |
| `AppError`, `AppErrorCode`                                           | `src/server/errors.ts`                         | `AppError`, `AppErrorCode`                                                      |
| `QuoteError`, `QuoteErrorCode`, `QuoteInput`, `Quote`                | `src/server/domain/quote.ts`                   | `QuoteError`, `QuoteErrorCode`, `QuoteInput`, `Quote`, `computeQuote`           |
| `ApplicationSummary`, `ApplicationDetail`, `JourneyStep`             | `src/server/services/application.service.ts`   | `ApplicationSummary`, `ApplicationDetail`, `JourneyStep`                        |
| `ApplicationService` (and the `QuoteError` to `AppError` arrows)     | `src/server/services/application.service.ts`   | `ApplicationService`, `quoteFailure`                                            |
| `AuthService`                                                        | `src/server/services/auth.service.ts`          | `AuthService`                                                                   |
| `SchoolSearchService`                                                | `src/server/services/school-search.service.ts` | `SchoolSearchService`                                                           |
| `ShortlistService`                                                   | `src/server/services/shortlist.service.ts`     | `ShortlistService`                                                              |
