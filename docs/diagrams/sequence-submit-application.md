# Sequence: a student starts an application

_What happens, in order, when a student (or a parent or agent applying for one) confirms a course and weeks on the course page. This is the money path: the price shown is checked against the price stored._

```mermaid
sequenceDiagram
  autonumber
  actor U as Student (browser)
  participant UI as CourseApply.tsx
  participant PX as Request guard (proxy.ts)
  participant R as POST /api/v1/applications
  participant A as AuthService
  participant S as ApplicationService.create
  participant DB as PostgreSQL

  U->>UI: Confirm course and weeks
  UI->>PX: POST {courseId, durationWeeks, expectedTotalMinor, expectedCurrency, accommodationId?, studentUserId?}
  alt site access code missing or wrong
    PX-->>UI: 401 or 503 (private site)
  else cross-site write
    PX-->>UI: 403 forbidden
  end
  PX->>R: pass through
  R->>A: currentActor(): session cookie, else Bearer token
  A->>DB: look up session and user
  DB-->>A: user, or none
  A-->>R: Actor (anonymous when nobody is signed in)
  R->>R: readJsonBody: 422 if not JSON, 413 if over 64 KiB
  R->>S: create(actor, JSON body)
  S->>S: requireUser (401), Zod parse (422), role check (403)
  alt agent names no student or itself, student names someone else, or parent names a student not in guardedStudentIds
    S-->>R: 403 forbidden
  end
  S->>DB: BEGIN
  S->>DB: select published course and school, FOR SHARE
  DB-->>S: course row (price, weeks limits)
  alt course not found or not published
    S-->>R: 404 not_found
  end
  opt parent applying for a child, or agent for a student
    S->>DB: select active guardianship or agent link, FOR SHARE
    alt no active link
      S-->>R: 403 forbidden
    end
  end
  opt accommodationId given
    S->>DB: select published accommodation at that school
    alt not found at that school
      S-->>R: 404 not_found
    end
  end
  S->>DB: select the course's price tiers
  S->>S: computeQuote(course, tiers, weeks)
  alt weeks missing, not whole or outside the limits, or total invalid or too large
    S-->>R: 422 validation_failed
  else price unit unsupported or course limits unusable
    S-->>R: 500 internal (a catalogue fault)
  else expectedTotalMinor sent and it differs from the computed total
    S-->>R: 409 conflict, reason quote_changed, with the new quote
  end
  S->>DB: insert application (status draft, quoted total and currency)
  S->>DB: insert status event (null to draft)
  S->>DB: insert nine journey steps
  S->>DB: COMMIT
  S->>DB: getById: select the application row (404 if missing or not a UUID)
  S->>S: assertAccess(actor, row, read)
  S->>DB: read journey steps and history
  S-->>R: ApplicationDetail
  R-->>UI: 201 {data}
  UI->>U: go to /applications/{id}
  Note over UI,U: On a 409 quote_changed the card shows the new quote and asks again
```

## Notes

- **The price is locked at submission.** The quote is computed inside the transaction, against the course row it just locked. Only the course row is share-locked; the price tiers are read without a lock, so an edit to a tier row in the same moment is not held back by this code. A guide price ("from" or "estimate" with no tier ladder) stores no total and the school confirms it.
- **The 409 is optional.** It happens only when the caller sends `expectedTotalMinor` and `expectedCurrency` (the web apply card always does) and the price is not a guide price. A native app or an older page may omit them, and then the server quotes and stores the price as it is now.
- **Who may apply is checked before the price is discussed.** A revoked parent or unlinked agent gets a 403, not "the price changed".
- **Errors have one path.** Services throw `AppError`; `withErrorHandling` in the route maps the code to a status (`unauthenticated` 401, `forbidden` 403, `not_found` 404, `conflict` 409, `payload_too_large` 413, `validation_failed` 422, `rate_limited` 429, `internal` 500, `unavailable` 503). This route as drawn does not itself use `rate_limited` or `unavailable`; those belong to other routes.
- **Simplified.** The diagram leaves out the request-guard's content-security-policy header and the exact column lists. It shows the successful path and the refusals in `create` and in the route, but not every internal check inside `getById`.

## Drawn from

| Step                          | Source                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| Browser call and 409 handling | `src/components/discovery/CourseApply.tsx` (the `fetch("/api/v1/applications")` call) |
| Guard                         | `src/proxy.ts`, `src/server/http/access-gate.ts`                                      |
| Route                         | `src/app/api/v1/applications/route.ts`, `src/lib/current-actor.ts`                    |
| Session lookup                | `src/server/services/auth.service.ts` (`actorFromCarriers`, `actorFromToken`)         |
| Create                        | `src/server/services/application.service.ts` (`create`, `getById`)                    |
| Quote                         | `src/server/domain/quote.ts` (`computeQuote`, `QuoteError`)                           |
| Error mapping                 | `src/server/http/responses.ts` (`withErrorHandling`, `STATUS_BY_CODE`)                |
