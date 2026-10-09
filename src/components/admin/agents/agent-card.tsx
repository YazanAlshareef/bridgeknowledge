import Link from "next/link";

import { Card } from "@/components/ui/card";
import { Heading } from "@/components/ui/heading";
import type { Locale } from "@/lib/locale";
import type { AiAgentSummary } from "@/server/services/ai-agent-registry.service";

import { AGENTS_COPY } from "./agents-copy";
import type { Format } from "./format";
import { ImplementationBadge, RuntimeBadge } from "./status-badges";
import { Time } from "./time";

/**
 * One agent in the directory. What it says depends on what is true: a planned
 * agent says it is not running and has no runtime, instead of showing empty
 * "last activity" rows as though it were merely quiet.
 */
export function AgentCard({
  agent,
  locale,
  format,
}: {
  agent: AiAgentSummary;
  locale: Locale;
  format: Format;
}) {
  const copy = AGENTS_COPY[locale];
  const d = copy.directory;
  const name = locale === "ar" ? agent.nameAr : agent.nameEn;
  const purpose = locale === "ar" ? agent.purposeAr : agent.purposeEn;
  const live =
    agent.implementationStatus === "implemented" ||
    agent.implementationStatus === "connected";

  return (
    <Card as="li" className="flex flex-col justify-between gap-4 p-5">
      <div>
        <Heading level={3} size="h3">
          <Link
            href={`/admin/agents/${agent.key}`}
            className="hover:underline focus-visible:underline"
          >
            {name}
          </Link>
        </Heading>
        <div className="mt-2 flex flex-wrap gap-2">
          <ImplementationBadge
            status={agent.implementationStatus}
            locale={locale}
          />
          <RuntimeBadge status={agent.runtimeStatus} locale={locale} />
        </div>
        <p className="text-ink-muted mt-3 text-sm">{purpose}</p>
      </div>

      <div className="border-line border-t pt-4">
        {agent.runtimeStatus === null ? (
          <p className="text-ink-muted text-sm">
            {agent.implementationStatus === "disabled"
              ? d.disabledNote
              : d.notRunningNote}
          </p>
        ) : agent.currentTask ? (
          <p className="text-sm">
            <span className="text-ink-muted">{d.now}: </span>
            <Link
              href={`/admin/agents/executions/${agent.currentTask.executionId}`}
              className="text-accent underline underline-offset-4"
            >
              <bdi>{agent.currentTask.description}</bdi>
            </Link>
          </p>
        ) : (
          <p className="text-ink-muted text-sm">{d.idleNote}</p>
        )}

        {live && (
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <div>
              <dt className="text-ink-muted">{d.lastActivity}</dt>
              <dd>
                {agent.lastActivityAt ? (
                  <Time value={agent.lastActivityAt} format={format} />
                ) : (
                  d.never
                )}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{d.lastSuccess}</dt>
              <dd>
                {agent.lastSuccessAt ? (
                  <Time value={agent.lastSuccessAt} format={format} />
                ) : (
                  d.never
                )}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{d.approvals}</dt>
              <dd className="tabular-nums">
                {format.number(agent.pendingApprovals)}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{d.failures}</dt>
              <dd className="tabular-nums">
                {format.number(agent.failuresLast24h)}
              </dd>
            </div>
          </dl>
        )}
      </div>
    </Card>
  );
}
