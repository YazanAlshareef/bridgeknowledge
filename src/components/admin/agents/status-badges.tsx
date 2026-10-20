import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { Locale } from "@/lib/locale";
import type {
  AiAgentImplementationStatus,
  AiAgentRuntimeStatus,
  AiApprovalStatus,
  AiExecutionStatus,
} from "@/server/domain/ai-agents";

import { AGENTS_COPY } from "./agents-copy";

/**
 * Badges for every status the Control Room shows. The words carry the meaning;
 * the tone is a hint (Badge draws a dot in the status colour and keeps the text
 * on `text-ink`, so nothing depends on hue alone).
 *
 * Implementation and runtime are two different badges on purpose: an agent that
 * is `connected` is not thereby `running`.
 */

const IMPLEMENTATION_TONE: Record<AiAgentImplementationStatus, BadgeTone> = {
  planned: "neutral",
  in_development: "neutral",
  implemented: "accent",
  connected: "success",
  disabled: "warning",
};

export function ImplementationBadge({
  status,
  locale,
}: {
  status: AiAgentImplementationStatus;
  locale: Locale;
}) {
  return (
    <Badge tone={IMPLEMENTATION_TONE[status]}>
      {AGENTS_COPY[locale].implementation[status]}
    </Badge>
  );
}

const RUNTIME_TONE: Record<AiAgentRuntimeStatus | "none", BadgeTone> = {
  idle: "neutral",
  running: "accent",
  waiting_for_approval: "warning",
  succeeded: "success",
  failed: "danger",
  paused: "warning",
  none: "neutral",
};

export function RuntimeBadge({
  status,
  locale,
}: {
  status: AiAgentRuntimeStatus | null;
  locale: Locale;
}) {
  const key = status ?? "none";
  return (
    <Badge tone={RUNTIME_TONE[key]}>{AGENTS_COPY[locale].runtime[key]}</Badge>
  );
}

const EXECUTION_TONE: Record<AiExecutionStatus, BadgeTone> = {
  queued: "neutral",
  running: "accent",
  waiting_approval: "warning",
  succeeded: "success",
  failed: "danger",
  cancelled: "neutral",
};

export function ExecutionBadge({
  status,
  locale,
}: {
  status: AiExecutionStatus;
  locale: Locale;
}) {
  return (
    <Badge tone={EXECUTION_TONE[status]}>
      {AGENTS_COPY[locale].executionStatus[status]}
    </Badge>
  );
}

const APPROVAL_TONE: Record<AiApprovalStatus, BadgeTone> = {
  pending: "warning",
  approved: "accent",
  rejected: "danger",
  cancelled: "neutral",
  consumed: "success",
};

export function ApprovalBadge({
  status,
  locale,
}: {
  status: AiApprovalStatus;
  locale: Locale;
}) {
  return (
    <Badge tone={APPROVAL_TONE[status]}>
      {AGENTS_COPY[locale].approvalStatus[status]}
    </Badge>
  );
}
