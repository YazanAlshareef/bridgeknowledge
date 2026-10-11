import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { Locale } from "@/lib/locale";
import type { ExecutionSummary } from "@/server/services/ai-agent-execution.service";

import { AGENTS_COPY } from "./agents-copy";
import type { Format } from "./format";
import { ExecutionBadge } from "./status-badges";
import { Time } from "./time";

/**
 * Executions as rows: stacked with their labels on a phone, a ruled grid from
 * `md`. A failed or stalled run says so in words on its own row, so it can be
 * found by reading as well as by scanning.
 */
export function ExecutionList({
  executions,
  locale,
  format,
  showAgent = true,
}: {
  executions: ExecutionSummary[];
  locale: Locale;
  format: Format;
  showAgent?: boolean;
}) {
  const copy = AGENTS_COPY[locale];
  const h = copy.history;
  const grid = showAgent
    ? "md:grid-cols-[11rem_12rem_1fr_9rem_5rem_11rem]"
    : "md:grid-cols-[11rem_1fr_9rem_5rem_11rem]";

  return (
    <div className="border-line bg-surface rounded-card border">
      <div
        aria-hidden="true"
        className={`text-ink-muted border-line hidden gap-4 border-b px-4 py-2 text-xs font-medium md:grid ${grid}`}
      >
        <span>{h.columns.created}</span>
        {showAgent && <span>{h.columns.agent}</span>}
        <span>{h.columns.task}</span>
        <span>{h.columns.status}</span>
        <span>{h.columns.attempt}</span>
        <span>{h.columns.lastReport}</span>
      </div>
      <ul className="divide-line divide-y">
        {executions.map((e) => (
          <li
            key={e.id}
            data-execution={e.id}
            className={`grid gap-x-4 gap-y-2 px-4 py-3 text-sm ${grid} md:items-center`}
          >
            <span className="text-ink-muted md:text-ink">
              <span className="md:sr-only">{h.columns.created}: </span>
              <Time value={e.createdAt} format={format} />
            </span>
            {showAgent && (
              <span className="min-w-0 font-medium">
                <Link
                  href={`/admin/agents/${e.agentKey}`}
                  className="hover:underline focus-visible:underline"
                >
                  <bdi>{locale === "ar" ? e.agentNameAr : e.agentNameEn}</bdi>
                </Link>
              </span>
            )}
            <span className="min-w-0">
              <Link
                href={`/admin/agents/executions/${e.id}`}
                className="text-accent break-words underline underline-offset-4"
              >
                <bdi>{e.taskDescription}</bdi>
              </Link>
              {e.errorSummary && (
                <span className="text-ink-muted mt-0.5 block break-words">
                  {copy.execution.error}: <bdi>{e.errorSummary}</bdi>
                </span>
              )}
            </span>
            <span className="flex flex-wrap items-center gap-1.5">
              <ExecutionBadge status={e.status} locale={locale} />
              {e.stalled && <Badge tone="warning">{h.stalled}</Badge>}
            </span>
            <span className="tabular-nums">
              <span className="text-ink-muted md:sr-only">
                {h.columns.attempt}:{" "}
              </span>
              {format.number(e.attempt)}
            </span>
            <span className="text-ink-muted">
              <span className="md:sr-only">{h.columns.lastReport}: </span>
              <Time value={e.lastEventAt} format={format} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
