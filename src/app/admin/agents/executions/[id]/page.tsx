import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { AGENTS_COPY } from "@/components/admin/agents/agents-copy";
import { EventItem } from "@/components/admin/agents/event-item";
import { ExecutionActions } from "@/components/admin/agents/execution-actions";
import { makeFormat } from "@/components/admin/agents/format";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import {
  ApprovalBadge,
  ExecutionBadge,
} from "@/components/admin/agents/status-badges";
import { Time } from "@/components/admin/agents/time";
import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { ErrorState } from "@/components/ui/error-state";
import { Heading } from "@/components/ui/heading";
import { currentLocale } from "@/lib/locale-server";
import {
  AiAgentExecutionService,
  MAX_ATTEMPTS,
} from "@/server/services/ai-agent-execution.service";

export const dynamic = "force-dynamic";

const executions = new AiAgentExecutionService();

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: AGENTS_COPY[await currentLocale()].execution.timeline };
}

/**
 * One execution in full. "What it is doing" and "next step" show only what the
 * agent reported: a missing value is said to be missing, and there is no
 * percentage unless the agent sent a current and a total.
 */
export default async function ExecutionDetailPage({ params }: Props) {
  const { id } = await params;
  const { actor, locale } = await requireAdminPage(
    `/admin/agents/executions/${id}`,
  );
  const copy = AGENTS_COPY[locale];
  const x = copy.execution;
  const format = makeFormat(locale);

  const loaded = await loadOrFail(() => executions.get(actor, id));

  if (!loaded.ok) {
    return (
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
        <Container className="py-8 sm:py-12">
          <AdminNav current="agents" locale={locale} />
          <ErrorState
            locale={locale}
            title={copy.unavailable.title}
            description={copy.unavailable.body}
            action={
              <Link
                href={`/admin/agents/executions/${id}`}
                className={buttonClassName("primary")}
              >
                {copy.unavailable.retry}
              </Link>
            }
          />
        </Container>
      </main>
    );
  }

  const e = loaded.value;
  const agentName = locale === "ar" ? e.agentNameAr : e.agentNameEn;
  const canRetry = e.status === "failed" && e.attempt < MAX_ATTEMPTS;

  const field = (label: string, value: React.ReactNode) => (
    <div>
      <dt className="text-ink-muted">{label}</dt>
      <dd className="break-words">{value}</dd>
    </div>
  );

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <AdminNav current="agents" locale={locale} />
        <p className="mb-3 text-sm">
          <Link
            href="/admin/agents/history"
            className="text-accent underline underline-offset-4"
          >
            {x.back}
          </Link>
        </p>
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          <bdi>{e.taskDescription}</bdi>
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ExecutionBadge status={e.status} locale={locale} />
          {e.stalled && <Badge tone="warning">{copy.history.stalled}</Badge>}
          <span className="text-ink-muted text-sm">
            <Link
              href={`/admin/agents/${e.agentKey}`}
              className="underline underline-offset-4"
            >
              <bdi>{agentName}</bdi>
            </Link>
          </span>
        </div>

        {e.stalled && (
          <p className="border-line bg-surface-sunken rounded-card mt-4 max-w-3xl border p-3 text-sm">
            {x.stalled}
          </p>
        )}
        {e.cancelRequestedAt && !isFinished(e.status) && (
          <p className="border-line bg-surface-sunken rounded-card mt-4 max-w-3xl border p-3 text-sm">
            {x.cancelRequested}
          </p>
        )}

        <div className="mt-4">
          <ExecutionActions
            executionId={e.id}
            status={e.status}
            cancelRequested={e.cancelRequestedAt !== null}
            canRetry={canRetry}
            locale={locale}
          />
        </div>

        <section aria-labelledby="live-title" className="mt-8">
          <Heading level={2} size="h2" id="live-title">
            {x.live}
          </Heading>
          <dl className="border-line bg-surface rounded-card mt-3 grid gap-x-6 gap-y-4 border p-5 text-sm sm:grid-cols-2">
            {field(
              x.currentStep,
              e.currentStep ? <bdi>{e.currentStep}</bdi> : x.notReported,
            )}
            {field(
              x.lastAction,
              e.lastAction ? <bdi>{e.lastAction}</bdi> : x.notReported,
            )}
            {field(
              x.nextStep,
              e.nextStep ? <bdi>{e.nextStep}</bdi> : x.nextNotReported,
            )}
            {field(
              x.progress,
              e.progress ? (
                <span className="tabular-nums">
                  {format.number(e.progress.current)} /{" "}
                  {format.number(e.progress.total)}
                </span>
              ) : (
                x.progressNotReported
              ),
            )}
            {field(
              x.waiting,
              e.waitingOn ? (
                <>
                  {copy.waitingOn[e.waitingOn]}
                  {e.waitingDetail && (
                    <>
                      {": "}
                      <bdi>{e.waitingDetail}</bdi>
                    </>
                  )}
                </>
              ) : (
                x.nothingWaiting
              ),
            )}
            {field(
              x.intended,
              e.intendedOutcome ? <bdi>{e.intendedOutcome}</bdi> : x.notStated,
            )}
          </dl>
        </section>

        {e.errorSummary && (
          <section aria-labelledby="error-title" className="mt-8">
            <Heading level={2} size="h2" id="error-title">
              {x.error}
            </Heading>
            <p className="border-line bg-surface rounded-card mt-3 border p-4 text-sm break-words">
              <bdi>{e.errorSummary}</bdi>
            </p>
          </section>
        )}

        <section aria-labelledby="facts-title" className="mt-8">
          <Heading level={2} size="h2" id="facts-title">
            {copy.agent.facts}
          </Heading>
          <dl className="border-line bg-surface rounded-card mt-3 grid gap-x-6 gap-y-4 border p-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {field(
              x.id,
              <span className="font-mono text-xs break-all">
                <bdi dir="ltr">{e.id}</bdi>
              </span>,
            )}
            {field(
              x.taskId,
              e.taskId ? (
                <span className="font-mono text-xs break-all">
                  <bdi dir="ltr">{e.taskId}</bdi>
                </span>
              ) : (
                x.notReported
              ),
            )}
            {field(
              x.attempt,
              <span className="tabular-nums">{format.number(e.attempt)}</span>,
            )}
            {field(x.trigger, copy.trigger[e.triggerKind])}
            {field(x.created, <Time value={e.createdAt} format={format} />)}
            {field(
              x.started,
              e.startedAt ? (
                <Time value={e.startedAt} format={format} />
              ) : (
                x.notReported
              ),
            )}
            {field(
              x.finished,
              e.finishedAt ? (
                <Time value={e.finishedAt} format={format} />
              ) : (
                x.notReported
              ),
            )}
            {field(
              x.lastReport,
              <Time value={e.lastEventAt} format={format} />,
            )}
            {field(
              x.input,
              e.inputSummary ? <bdi>{e.inputSummary}</bdi> : x.notReported,
            )}
            {field(
              x.output,
              e.outputSummary ? <bdi>{e.outputSummary}</bdi> : x.notReported,
            )}
          </dl>
        </section>

        <section aria-labelledby="usage-title" className="mt-8">
          <Heading level={2} size="h2" id="usage-title">
            {x.usage}
          </Heading>
          {e.usage ? (
            <dl className="border-line bg-surface rounded-card mt-3 grid gap-x-6 gap-y-4 border p-5 text-sm sm:grid-cols-3">
              {field(
                x.tokensIn,
                <span className="tabular-nums">
                  {format.number(e.usage.inputTokens)}
                </span>,
              )}
              {field(
                x.tokensOut,
                <span className="tabular-nums">
                  {format.number(e.usage.outputTokens)}
                </span>,
              )}
              {field(
                x.cost,
                e.usage.estimatedCostMicroUsd === null ? (
                  x.costNone
                ) : (
                  <span className="tabular-nums">
                    {format.microUsd(e.usage.estimatedCostMicroUsd)}{" "}
                    {x.costUnit}
                  </span>
                ),
              )}
            </dl>
          ) : (
            <p className="text-ink-muted mt-3 text-sm">{x.usageNone}</p>
          )}
        </section>

        <section aria-labelledby="tools-title" className="mt-8">
          <Heading level={2} size="h2" id="tools-title">
            {x.toolsRequested} / {x.toolsExecuted}
          </Heading>
          <div className="mt-3 grid gap-6 text-sm sm:grid-cols-2">
            <div>
              <h3 className="text-ink-muted mb-2">{x.toolsRequested}</h3>
              {e.toolsRequested.length === 0 ? (
                <p className="text-ink-muted">{x.noneRequested}</p>
              ) : (
                <ul className="space-y-1 font-mono text-xs">
                  {e.toolsRequested.map((tool) => (
                    <li key={tool}>
                      <bdi dir="ltr">{tool}</bdi>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="text-ink-muted mb-2">{x.toolsExecuted}</h3>
              {e.toolsExecuted.length === 0 ? (
                <p className="text-ink-muted">{x.noneExecuted}</p>
              ) : (
                <ul className="space-y-1">
                  {e.toolsExecuted.map((tool, index) => (
                    <li key={`${tool.toolKey}-${index}`}>
                      <span className="font-mono text-xs">
                        <bdi dir="ltr">{tool.toolKey}</bdi>
                      </span>{" "}
                      <span className="text-ink-muted">
                        {tool.outcome === "success"
                          ? copy.words.outcomeSuccess
                          : copy.words.outcomeFailure}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        <section aria-labelledby="approvals-title" className="mt-8">
          <Heading level={2} size="h2" id="approvals-title">
            {x.approvals}
          </Heading>
          {e.approvals.length === 0 ? (
            <p className="text-ink-muted mt-3 text-sm">{x.noApprovals}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {e.approvals.map((approval) => (
                <li
                  key={approval.id}
                  className="border-line bg-surface rounded-card border p-3 text-sm"
                >
                  <ApprovalBadge status={approval.status} locale={locale} />{" "}
                  <span className="font-mono text-xs">
                    <bdi dir="ltr">{approval.actionKey}</bdi>
                  </span>
                  <p className="mt-1 break-words">
                    <bdi>{approval.description}</bdi>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {e.retries.length > 0 && (
          <section aria-labelledby="attempts-title" className="mt-8">
            <Heading level={2} size="h2" id="attempts-title">
              {x.attempts}
            </Heading>
            <ul className="mt-3 space-y-2 text-sm">
              {e.retries.map((retry) => (
                <li
                  key={retry.id}
                  className="flex flex-wrap items-center gap-2"
                >
                  <Link
                    href={`/admin/agents/executions/${retry.id}`}
                    className="text-accent underline underline-offset-4"
                  >
                    {x.attempt} {format.number(retry.attempt)}
                  </Link>
                  <ExecutionBadge status={retry.status} locale={locale} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="timeline-title" className="mt-8">
          <Heading level={2} size="h2" id="timeline-title">
            {x.timeline}
          </Heading>
          <ol className="mt-4 max-w-3xl">
            {e.timeline.map((event) => (
              <EventItem
                key={event.seq}
                event={event}
                locale={locale}
                format={format}
              />
            ))}
          </ol>
        </section>
      </Container>
    </main>
  );
}

function isFinished(status: string): boolean {
  return (
    status === "succeeded" || status === "failed" || status === "cancelled"
  );
}
