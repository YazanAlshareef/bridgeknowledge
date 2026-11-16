# State diagrams: application, journey and price proposal

_Three lifecycles as the code defines them: the application status, the journey stages and steps attached to it, and the price change proposal. Drawn from the code at `8fc2357` (`main`), not from the other documents._

## 1. Application status

```mermaid
stateDiagram-v2
  [*] --> draft : create
  draft --> submitted : applicant
  draft --> cancelled : applicant
  submitted --> under_review : school
  submitted --> withdrawn : applicant
  submitted --> cancelled : applicant
  under_review --> awaiting_documents : school
  under_review --> conditional_offer : school
  under_review --> offer_issued : school
  under_review --> rejected : school
  under_review --> withdrawn : applicant
  awaiting_documents --> under_review : school
  awaiting_documents --> rejected : school
  awaiting_documents --> withdrawn : applicant
  conditional_offer --> offer_issued : school
  conditional_offer --> rejected : school
  conditional_offer --> withdrawn : applicant
  offer_issued --> offer_accepted : applicant
  offer_issued --> rejected : school
  offer_issued --> withdrawn : applicant
  offer_accepted --> payment_pending : school
  offer_accepted --> withdrawn : applicant
  payment_pending --> confirmed : school
  payment_pending --> withdrawn : applicant
  payment_pending --> cancelled : applicant
  confirmed --> enrolled : school
  confirmed --> cancelled : applicant
  enrolled --> [*]
  rejected --> [*]
  withdrawn --> [*]
  cancelled --> [*]
```

## 2. Journey stages and step statuses

Stages, in the order `JOURNEY_STAGES` lists them:

```mermaid
stateDiagram-v2
  direction LR
  [*] --> discovery
  discovery --> application
  application --> acceptance
  acceptance --> visa
  visa --> accommodation
  accommodation --> flight
  flight --> pre_departure
  pre_departure --> arrival
  arrival --> study
  study --> [*]
```

Statuses of one journey step:

```mermaid
stateDiagram-v2
  state "any status" as anyStatus
  [*] --> not_started : create, seven stages
  [*] --> complete : create, discovery
  [*] --> in_progress : create, application
  anyStatus --> not_started : setJourneyStep
  anyStatus --> in_progress : setJourneyStep
  anyStatus --> blocked : setJourneyStep
  anyStatus --> complete : setJourneyStep
  anyStatus --> not_applicable : setJourneyStep
  anyStatus --> in_progress : transition reaches a mapped status
```

## 3. Price change proposal

```mermaid
stateDiagram-v2
  [*] --> proposed : propose
  proposed --> approved : approve
  proposed --> rejected : reject
  proposed --> withdrawn : withdraw
  approved --> applied : apply
  approved --> stale : apply finds the price moved
  approved --> withdrawn : withdraw
  rejected --> [*]
  applied --> [*]
  withdrawn --> [*]
  stale --> [*]
```

## How to read it

### Application status

- **Two separate rules, both from `application-status.ts`.** The transition table (`TRANSITIONS`) says which moves exist. The role table (`TRANSITION_ROLES`) says which roles may set each target status. `checkTransition` tests the table first (reason `invalid_transition`), then the role (reason `role_not_permitted`).
- **Role labels.** `applicant` means a `student`, `parent` or `agent`. `school` means a `school` role. The `admin` role passes the role check for every target (`roleCanSetStatus` returns true for it) and is not drawn on each edge.
- **The role rule depends on the target status, not on the edge.** `TRANSITION_ROLES` is keyed by the status being entered, so each edge label is the entry for its target. For example `under_review` is `school` whether it is entered from `submitted` or from `awaiting_documents`.
- **Terminal statuses.** `enrolled`, `rejected`, `withdrawn` and `cancelled` have an empty list in `TRANSITIONS`, which is what `isTerminalStatus` tests.
- **A third check sits outside this file.** `ApplicationService.transition` also requires that the actor is attached to the application (`canAccessApplication` with `transition_status`): the student, an active guardian, the assigned agent, or school staff of that school once `submittedAt` is set. Admin bypasses that check (a `system` actor never gets that far: `transition` calls `requireUser` first). The service reads the row first, so an actor who may not read it gets `not_found`.
- **What a successful move writes.** In one transaction `transition` updates the status (sets `submittedAt` on `submitted`, `decisionAt` on `offer_issued` or `rejected`), appends a row to `application_status_events`, and for the statuses below sets the matching journey step to `in_progress`.
- **Start.** `ApplicationService.create` inserts the row as `draft` with an event whose `fromStatus` is null.

### Journey stages and steps

- **The nine stages** are `discovery`, `application`, `acceptance`, `visa`, `accommodation`, `flight`, `pre_departure`, `arrival`, `study`. The arrows only show the order of the array. No code checks that order: `setJourneyStep` takes any stage and any status.
- **Which stage a status enters** (`stageForStatus`, used by `transition`):

| Status entered                                            | Stage         |
| --------------------------------------------------------- | ------------- |
| `submitted`, `under_review`, `awaiting_documents`         | `application` |
| `conditional_offer`, `offer_issued`, `offer_accepted`     | `acceptance`  |
| `payment_pending`, `confirmed`                            | `visa`        |
| `enrolled`                                                | `study`       |
| any other (`draft`, `rejected`, `withdrawn`, `cancelled`) | none          |

- **Effect of a mapped stage.** When a stage is mapped, `transition` sets `applications.currentStage` to it and sets that stage's step to `in_progress`, whatever status the step had.
- **Step statuses** are `not_started`, `in_progress`, `blocked`, `complete`, `not_applicable`. There is no transition table for them. `create` lays out all nine steps: `discovery` as `complete`, `application` as `in_progress`, the other seven as `not_started`. `setJourneyStep` then writes the status it is given, sets `completedAt` when that status is `complete` and clears it otherwise. The "any status" box stands for "whatever the step has now".
- **Who may call `setJourneyStep`.** It checks `canAccessApplication` with action `update`: the student, an active guardian or the assigned agent. School staff are refused by design (the code comment says the steps are the applicant's own record). Admin bypasses the check.

### Price change proposal

- **Table.** `TRANSITIONS` in `pricing.ts` (read through `canTransitionPriceProposal`). `rejected`, `applied`, `withdrawn` and `stale` have no way out.
- **Who.** Each method that moves a proposal (`propose`, `decide`, `apply`, `withdraw`, `act`) starts with `requireAgentAdmin`, which is `requireRole(actor, "admin")`. So an administrator drives each edge.
- **In this service `stale` is set in one place.** `PriceProposalService.apply` updates the course only if its price and currency still match those recorded when proposed. If not, it marks the proposal `stale`, records an event and, after the transaction commits, throws a `conflict`.
- **Approval is not application.** `approve` changes only the proposal. In this service the course row is updated only in `apply`.
- **A large change needs a note.** `decide` refuses an approval with `validation_failed` (reason `note_required`) when `assessPriceChange` says the change is `large` and the note is shorter than `PRICE_LIMITS.reasonMin` (10).
- **One open proposal per course.** `propose` throws a `conflict` when its insert returns no row (`onConflictDoNothing`). `isOpenPriceProposal` treats `proposed` and `approved` as open.

### Left out

- **Not drawn: the AI agent execution status** (`queued`, `running`, `waiting_approval`, `succeeded`, `failed`, `cancelled`, in `ai-agents.ts`), **the AI approval status** (`pending`, `approved`, `rejected`, `cancelled`, `consumed`, same file) and **the marketing draft** (`marketing.ts`). Each has its own transition table. The price proposal was picked because its table, service methods and one non-obvious edge (`stale`) read most directly.
- Application: the actor checks and the per-transition side effects other than those listed above are not shown, and neither is the `reference` generation.
- Price proposal: the events table (`priceChangeEvents`) and the separate `PriceChangeVerdict` checks made when proposing are not drawn.

## Drawn from

| Diagram                  | Source file                                     | Names                                                                                                         |
| ------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Application status       | `src/server/domain/application-status.ts`       | `TRANSITIONS`, `TRANSITION_ROLES`, `isTerminalStatus`, `canTransition`, `roleCanSetStatus`, `checkTransition` |
| Application status       | `src/server/domain/enums.ts`                    | `APPLICATION_STATUSES`, `USER_ROLES`                                                                          |
| Application status       | `src/server/services/application.service.ts`    | `ApplicationService.create`, `ApplicationService.transition`                                                  |
| Application status       | `src/server/auth/application-access.ts`         | `canAccessApplication`, `ApplicationAction`                                                                   |
| Journey stages           | `src/server/domain/enums.ts`                    | `JOURNEY_STAGES`, `JOURNEY_STEP_STATUSES`                                                                     |
| Journey stages and steps | `src/server/services/application.service.ts`    | `create`, `transition`, `setJourneyStep`, `stageForStatus`                                                    |
| Price change proposal    | `src/server/domain/pricing.ts`                  | `PRICE_PROPOSAL_STATUSES`, `TRANSITIONS`, `canTransitionPriceProposal`, `isOpenPriceProposal`, `PRICE_LIMITS` |
| Price change proposal    | `src/server/services/price-proposal.service.ts` | `propose`, `decide`, `apply`, `withdraw`, `act`                                                               |
| Price change proposal    | `src/server/auth/ai-agent-access.ts`            | `requireAgentAdmin`                                                                                           |
