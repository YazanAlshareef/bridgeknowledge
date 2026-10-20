import Link from "next/link";

import type { Locale } from "@/lib/locale";
import type { AiAgentEventType } from "@/server/domain/ai-agents";

import { AGENTS_COPY } from "./agents-copy";
import type { Format } from "./format";
import { Time } from "./time";

export interface EventView {
  seq: number;
  type: AiAgentEventType;
  occurredAt: Date;
  summary: string | null;
  toolKey: string | null;
  integration: string | null;
  outcome: "success" | "failure" | null;
  actor: string | null;
  /** Shown on the activity feed, where events from many agents mix. */
  agentName?: string;
  executionId?: string | null;
}

/**
 * One event: when, what kind, and in the agent's own words what it said. A
 * failure and a person's action are said in words (and an administrator is
 * named), never only by a colour.
 */
export function EventItem({
  event,
  locale,
  format,
}: {
  event: EventView;
  locale: Locale;
  format: Format;
}) {
  const copy = AGENTS_COPY[locale];
  return (
    <li className="border-line relative border-s ps-5 pb-5 last:pb-0">
      <span
        aria-hidden="true"
        className={
          event.outcome === "failure"
            ? "bg-danger absolute -start-[5px] top-1.5 size-2.5 rounded-full"
            : "bg-accent absolute -start-[5px] top-1.5 size-2.5 rounded-full"
        }
      />
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-ink font-medium">{copy.events[event.type]}</span>
        {event.outcome && (
          <span className="text-ink-muted text-sm">
            {event.outcome === "success"
              ? copy.words.outcomeSuccess
              : copy.words.outcomeFailure}
          </span>
        )}
        <span className="text-ink-muted text-sm">
          <Time value={event.occurredAt} format={format} seconds />
        </span>
      </div>
      {event.agentName && (
        <p className="text-ink-muted mt-0.5 text-sm">
          <bdi>{event.agentName}</bdi>
        </p>
      )}
      {event.summary && (
        <p className="text-ink mt-1 text-sm break-words">
          <bdi>{event.summary}</bdi>
        </p>
      )}
      {(event.toolKey || event.integration || event.actor) && (
        <p className="text-ink-muted mt-1 text-sm">
          {event.toolKey && (
            <span className="font-mono text-xs">
              <bdi dir="ltr">{event.toolKey}</bdi>
            </span>
          )}
          {event.integration && (
            <span>
              {event.toolKey ? " · " : ""}
              <bdi>{event.integration}</bdi>
            </span>
          )}
          {event.actor && (
            <span>
              {event.toolKey || event.integration ? " · " : ""}
              {copy.words.by} <bdi>{event.actor}</bdi>
            </span>
          )}
        </p>
      )}
      {event.executionId && event.agentName && (
        <p className="mt-1 text-sm">
          <Link
            href={`/admin/agents/executions/${event.executionId}`}
            className="text-accent underline underline-offset-4"
          >
            {copy.approvals.openExecution}
          </Link>
        </p>
      )}
    </li>
  );
}
