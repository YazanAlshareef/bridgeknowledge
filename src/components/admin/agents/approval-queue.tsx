import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Heading } from "@/components/ui/heading";
import type { Locale } from "@/lib/locale";
import type { ApprovalRow } from "@/server/services/ai-agent-approval.service";

import { AGENTS_COPY } from "./agents-copy";
import { ApprovalDecision } from "./approval-decision";
import type { Format } from "./format";
import { ApprovalBadge } from "./status-badges";
import { Time } from "./time";

/**
 * The approval queue. Pending ones carry the decision buttons; decided ones
 * stay visible below, with who decided and what became of the action, so the
 * record is readable where the work is done.
 */
export function ApprovalQueue({
  approvals,
  locale,
  format,
}: {
  approvals: ApprovalRow[];
  locale: Locale;
  format: Format;
}) {
  const copy = AGENTS_COPY[locale].approvals;
  const pending = approvals.filter((a) => a.status === "pending");
  const decided = approvals.filter((a) => a.status !== "pending");

  return (
    <section
      id="approvals"
      aria-labelledby="approvals-title"
      className="scroll-mt-24"
    >
      <Heading level={2} size="h2" id="approvals-title">
        {copy.heading}
      </Heading>
      <p className="text-ink-muted mt-2 max-w-3xl text-sm">{copy.lead}</p>

      {pending.length === 0 ? (
        <EmptyState className="mt-4" icon="check" title={copy.none} />
      ) : (
        <ul className="mt-4 space-y-4">
          {pending.map((approval) => (
            <Card
              as="li"
              key={approval.id}
              className="p-5"
              data-approval={approval.id}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Heading level={3} size="h3">
                  <Link
                    href={`/admin/agents/${approval.agentKey}`}
                    className="hover:underline focus-visible:underline"
                  >
                    <bdi>
                      {locale === "ar"
                        ? approval.agentNameAr
                        : approval.agentNameEn}
                    </bdi>
                  </Link>
                </Heading>
                <ApprovalBadge status={approval.status} locale={locale} />
                {approval.expired && (
                  <Badge tone="danger">{copy.expired}</Badge>
                )}
              </div>
              <p className="mt-3 text-sm break-words">
                <bdi>{approval.description}</bdi>
              </p>
              {approval.payloadSummary && (
                <p className="text-ink-muted mt-1 text-sm break-words">
                  <bdi>{approval.payloadSummary}</bdi>
                </p>
              )}
              <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-ink-muted">{copy.action}</dt>
                  <dd className="font-mono text-xs break-all">
                    <bdi dir="ltr">{approval.actionKey}</bdi>
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">{copy.requested}</dt>
                  <dd>
                    <Time value={approval.requestedAt} format={format} />
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">{copy.expires}</dt>
                  <dd>
                    <Time value={approval.expiresAt} format={format} />
                  </dd>
                </div>
              </dl>
              {approval.expired && (
                <p className="text-ink-muted mt-2 text-sm">
                  {copy.expiredHint}
                </p>
              )}
              <p className="mt-3 text-sm">
                <Link
                  href={`/admin/agents/executions/${approval.executionId}`}
                  className="text-accent underline underline-offset-4"
                >
                  {copy.openExecution}
                </Link>
              </p>
              <div className="border-line mt-4 border-t pt-4">
                <ApprovalDecision
                  approvalId={approval.id}
                  agentName={
                    locale === "ar"
                      ? approval.agentNameAr
                      : approval.agentNameEn
                  }
                  actionKey={approval.actionKey}
                  description={approval.description}
                  expired={approval.expired}
                  locale={locale}
                />
              </div>
            </Card>
          ))}
        </ul>
      )}

      {decided.length > 0 && (
        <div className="mt-8">
          <Heading level={3} size="h3">
            {copy.recent}
          </Heading>
          <ul className="divide-line border-line bg-surface rounded-card mt-3 divide-y border">
            {decided.slice(0, 8).map((approval) => (
              <li
                key={approval.id}
                className="p-4 text-sm"
                data-decided={approval.id}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    <bdi>
                      {locale === "ar"
                        ? approval.agentNameAr
                        : approval.agentNameEn}
                    </bdi>
                  </span>
                  <ApprovalBadge status={approval.status} locale={locale} />
                  <span className="font-mono text-xs">
                    <bdi dir="ltr">{approval.actionKey}</bdi>
                  </span>
                </div>
                <p className="text-ink-muted mt-1">
                  {approval.decidedBy && (
                    <>
                      {copy.decidedBy} <bdi>{approval.decidedBy}</bdi>{" "}
                    </>
                  )}
                  {approval.decidedAt && (
                    <Time value={approval.decidedAt} format={format} />
                  )}
                  {approval.outcome && (
                    <>
                      {" · "}
                      {approval.outcome === "success"
                        ? copy.outcomeSuccess
                        : copy.outcomeFailure}
                    </>
                  )}
                </p>
                {approval.decisionNote && (
                  <p className="mt-1 break-words">
                    <bdi>{approval.decisionNote}</bdi>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
