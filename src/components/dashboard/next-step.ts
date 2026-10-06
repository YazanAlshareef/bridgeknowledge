import type { ApplicationStatus } from "@/server/domain/enums";

/**
 * What a signed-in student, parent or agent should do next, worked out from
 * data the dashboard already has: each application's status, the unread
 * message counts, and the account's pending link requests. Pure and
 * framework-free, so the rule is testable and a native client could mirror it.
 *
 * It names ONE thing. Several applications can need attention at once; the
 * card shows the most pressing and the list below shows the rest.
 */

export type NextStepRole = "student" | "parent" | "agent";

export interface NextStepApplication {
  id: string;
  status: ApplicationStatus;
  school: { name: string };
  student: { firstName: string; lastName: string };
}

export type NextStep =
  | { kind: "accept_offer"; application: NextStepApplication }
  | { kind: "documents"; application: NextStepApplication }
  | { kind: "read_messages"; application: NextStepApplication; unread: number }
  | { kind: "answer_request"; target: "family" | "representation" }
  | { kind: "submit_draft"; application: NextStepApplication }
  | { kind: "continue_journey"; application: NextStepApplication }
  | { kind: "conditional_offer"; application: NextStepApplication }
  | { kind: "waiting"; application: NextStepApplication }
  | { kind: "enrolled"; application: NextStepApplication }
  | { kind: "link_student"; target: "family" | "representation" }
  | { kind: "find_school"; forLinked: boolean };

/** A step that comes from something open, as opposed to the two fallbacks. */
type Pressing = Exclude<NextStep, { kind: "link_student" | "find_school" }>;

export interface NextStepInput {
  role: NextStepRole;
  applications: readonly NextStepApplication[];
  /** Unread messages per application id. */
  unread: ReadonlyMap<string, number>;
  /**
   * Link requests waiting for THIS account to answer (a student asked to link
   * by a parent, or to be represented by an agent). Both are 0 for a parent or
   * an agent, who only send requests.
   */
  pendingRequests: { family: number; representation: number };
  /** A parent's active guardianships, or an agent's active student links. */
  activeLinks: number;
}

/** Lower is more pressing. Ties keep the order the applications came in. */
const WEIGHT = {
  accept_offer: 10,
  documents: 20,
  read_messages: 30,
  answer_request: 35,
  submit_draft: 40,
  continue_journey: 50,
  conditional_offer: 60,
  waiting: 70,
  enrolled: 80,
} as const;

function forApplication(
  application: NextStepApplication,
  unread: number,
): Pressing | null {
  if (unread > 0) return { kind: "read_messages", application, unread };
  switch (application.status) {
    case "offer_issued":
      return { kind: "accept_offer", application };
    case "awaiting_documents":
      return { kind: "documents", application };
    case "draft":
      return { kind: "submit_draft", application };
    case "offer_accepted":
    case "payment_pending":
    case "confirmed":
      return { kind: "continue_journey", application };
    case "conditional_offer":
      return { kind: "conditional_offer", application };
    case "submitted":
    case "under_review":
      return { kind: "waiting", application };
    case "enrolled":
      return { kind: "enrolled", application };
    case "rejected":
    case "withdrawn":
    case "cancelled":
      return null;
  }
}

export function nextStepFor(input: NextStepInput): NextStep {
  const candidates: Pressing[] = [];

  for (const application of input.applications) {
    const unread = input.unread.get(application.id) ?? 0;
    // A decision that is waiting on the family outranks the same
    // application's unread messages: the offer is what they must act on.
    const decision =
      application.status === "offer_issued" ||
      application.status === "awaiting_documents"
        ? forApplication(application, 0)
        : null;
    const step = decision ?? forApplication(application, unread);
    if (step) candidates.push(step);
  }

  if (input.pendingRequests.family > 0) {
    candidates.push({ kind: "answer_request", target: "family" });
  } else if (input.pendingRequests.representation > 0) {
    candidates.push({ kind: "answer_request", target: "representation" });
  }

  let best: Pressing | null = null;
  for (const candidate of candidates) {
    if (best === null || WEIGHT[candidate.kind] < WEIGHT[best.kind]) {
      best = candidate;
    }
  }
  if (best) return best;

  // Nothing open. Parents and agents can only apply for someone linked to
  // them, so with nobody linked the first step is the link, not a school.
  if (input.role === "parent" && input.activeLinks === 0) {
    return { kind: "link_student", target: "family" };
  }
  if (input.role === "agent" && input.activeLinks === 0) {
    return { kind: "link_student", target: "representation" };
  }
  return {
    kind: "find_school",
    forLinked: input.role !== "student" && input.activeLinks > 0,
  };
}
