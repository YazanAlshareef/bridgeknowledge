import type { ApplicationStatus, JourneyStage, UserRole } from "./enums";

/**
 * Allowed application status transitions.
 *
 * Applications are auditable: every change is recorded in
 * `application_status_events`. Arbitrary status writes are rejected, so a
 * caller cannot jump an application straight from `draft` to `enrolled`.
 */
const TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  draft: ["submitted", "cancelled"],
  submitted: ["under_review", "withdrawn", "cancelled"],
  under_review: [
    "awaiting_documents",
    "conditional_offer",
    "offer_issued",
    "rejected",
    "withdrawn",
  ],
  awaiting_documents: ["under_review", "rejected", "withdrawn"],
  conditional_offer: ["offer_issued", "rejected", "withdrawn"],
  offer_issued: ["offer_accepted", "rejected", "withdrawn"],
  offer_accepted: ["payment_pending", "withdrawn"],
  payment_pending: ["confirmed", "withdrawn", "cancelled"],
  confirmed: ["enrolled", "cancelled"],
  enrolled: [],
  rejected: [],
  withdrawn: [],
  cancelled: [],
};

/**
 * Which roles may drive a given transition.
 *
 * `admin` is permitted everywhere. This is a domain-level rule; it does not
 * replace the ownership check (is this actor attached to this application?),
 * which lives in the application service.
 */
const TRANSITION_ROLES: Partial<
  Record<ApplicationStatus, readonly UserRole[]>
> = {
  submitted: ["student", "parent", "agent"],
  under_review: ["school"],
  awaiting_documents: ["school"],
  conditional_offer: ["school"],
  offer_issued: ["school"],
  offer_accepted: ["student", "parent", "agent"],
  payment_pending: ["school"],
  confirmed: ["school"],
  enrolled: ["school"],
  rejected: ["school"],
  withdrawn: ["student", "parent", "agent"],
  cancelled: ["student", "parent", "agent"],
};

/** Statuses from which an application can no longer move. */
export function isTerminalStatus(status: ApplicationStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

export function allowedTransitionsFrom(
  status: ApplicationStatus,
): readonly ApplicationStatus[] {
  return TRANSITIONS[status];
}

export function canTransition(
  from: ApplicationStatus,
  to: ApplicationStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

/**
 * Whether `role` is permitted to move an application to `to`.
 * Ownership is checked separately — see `assertCanTransition`.
 */
export function roleCanSetStatus(
  role: UserRole,
  to: ApplicationStatus,
): boolean {
  if (role === "admin") return true;
  const allowed = TRANSITION_ROLES[to];
  return allowed ? allowed.includes(role) : false;
}

export type TransitionRefusal =
  | { ok: true }
  | { ok: false; reason: "invalid_transition" | "role_not_permitted" };

export function checkTransition(
  from: ApplicationStatus,
  to: ApplicationStatus,
  role: UserRole,
): TransitionRefusal {
  if (!canTransition(from, to)) {
    return { ok: false, reason: "invalid_transition" };
  }
  if (!roleCanSetStatus(role, to)) {
    return { ok: false, reason: "role_not_permitted" };
  }
  return { ok: true };
}

/**
 * The journey steps the applicant records themselves, from the visa on. A
 * school reads them and never sets them.
 */
export const APPLICANT_STAGES: readonly JourneyStage[] = [
  "visa",
  "accommodation",
  "flight",
  "pre_departure",
  "arrival",
  "study",
];

const APPLICANT_STAGES_OPEN_FROM: readonly ApplicationStatus[] = [
  "offer_accepted",
  "payment_pending",
  "confirmed",
  "enrolled",
];

/**
 * Whether the applicant's own steps (visa, flight, arrival and the rest) may
 * be recorded yet. They open once the offer is accepted (the co-owner's
 * decision, 2026-12-17): before that there may be no place to apply a visa
 * for, and the steps read as promises the platform has not made.
 */
export function applicantStageIsOpen(status: ApplicationStatus): boolean {
  return APPLICANT_STAGES_OPEN_FROM.includes(status);
}
