import type { BadgeTone } from "@/components/ui/badge";
import type { ApplicationStatus } from "@/server/domain/enums";

/**
 * The Badge tone for each application status. Typed over the enum, so a new
 * status fails the typecheck here until it has a tone, rather than falling to
 * a default. The words come from `APPLICATION_STATUS_LABEL`; the tone is only
 * a second cue beside them, never the only one.
 *
 * Neutral is for "nothing to act on yet or any more", accent for "moving",
 * warning for "waiting on a person", success for good news and danger for a
 * refusal.
 */
export const APPLICATION_STATUS_TONE: Record<ApplicationStatus, BadgeTone> = {
  draft: "neutral",
  submitted: "accent",
  under_review: "accent",
  awaiting_documents: "warning",
  conditional_offer: "accent",
  offer_issued: "success",
  offer_accepted: "accent",
  payment_pending: "warning",
  confirmed: "success",
  enrolled: "success",
  rejected: "danger",
  withdrawn: "neutral",
  cancelled: "neutral",
};
