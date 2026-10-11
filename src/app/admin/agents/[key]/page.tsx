import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { AgentControls } from "@/components/admin/agents/agent-controls";
import { AGENTS_COPY } from "@/components/admin/agents/agents-copy";
import { ExecutionList } from "@/components/admin/agents/execution-list";
import { makeFormat } from "@/components/admin/agents/format";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import {
  ImplementationBadge,
  RuntimeBadge,
} from "@/components/admin/agents/status-badges";
import { Time } from "@/components/admin/agents/time";
import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Heading } from "@/components/ui/heading";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";

export const dynamic = "force-dynamic";

const registry = new AiAgentRegistryService();
const executions = new AiAgentExecutionService();

type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ key }, locale, actor] = await Promise.all([
    params,
    currentLocale(),
    currentActor(),
  ]);
  // Only an administrator's request reaches the registry; anyone else gets the
  // generic title (the page itself answers them with a 404).
  const found =
    actor.kind === "user" && actor.role === "admin"
      ? await registry.get(actor, key).catch(() => null)
      : null;
  return {
    title: found
      ? locale === "ar"
        ? found.nameAr
        : found.nameEn
      : AGENTS_COPY[locale].title,
  };
}

function List({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0)
    return <p className="text-ink-muted text-sm">{empty}</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li
          key={item}
          className="border-line rounded-control border px-2 py-1 font-mono text-xs"
        >
          <bdi dir="ltr">{item}</bdi>
        </li>
      ))}
    </ul>
  );
}

/** One agent: what it is, what is true about it right now, and the controls. */
export default async function AgentDetailPage({ params }: Props) {
  const { key } = await params;
  const { actor, locale } = await requireAdminPage(`/admin/agents/${key}`);
  const copy = AGENTS_COPY[locale];
  const a = copy.agent;
  const format = makeFormat(locale);

  const loaded = await loadOrFail(async () => {
    const [agent, recent] = await Promise.all([
      registry.get(actor, key),
      executions.list(actor, { agent: key, pageSize: 10 }),
    ]);
    return { agent, recent };
  });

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
                href={`/admin/agents/${key}`}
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

  const { agent, recent } = loaded.value;
  const name = locale === "ar" ? agent.nameAr : agent.nameEn;
  const purpose = locale === "ar" ? agent.purposeAr : agent.purposeEn;
  const responsibilities =
    locale === "ar" ? agent.responsibilitiesAr : agent.responsibilitiesEn;
  const dash = copy.execution.notReported;

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <AdminNav current="agents" locale={locale} />
        <p className="mb-3 text-sm">
          <Link
            href="/admin/agents"
            className="text-accent underline underline-offset-4"
          >
            {a.back}
          </Link>
        </p>
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          <bdi>{name}</bdi>
        </h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <ImplementationBadge
            status={agent.implementationStatus}
            locale={locale}
          />
          <RuntimeBadge status={agent.runtimeStatus} locale={locale} />
        </div>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {purpose}
        </p>

        {agent.refusal && (
          <p className="border-line bg-surface-sunken rounded-card mt-4 max-w-3xl border p-3 text-sm">
            {a.refusal[agent.refusal]}
          </p>
        )}

        {agent.warnings.length > 0 && (
          <section aria-labelledby="warnings-title" className="mt-8">
            <Heading level={2} size="h2" id="warnings-title">
              {a.warnings}
            </Heading>
            <ul className="mt-3 space-y-2">
              {agent.warnings.map((warning, index) => (
                <li
                  key={`${warning.kind}-${warning.executionId ?? index}`}
                  className="border-line bg-surface rounded-card border p-3 text-sm"
                >
                  <Badge tone="warning">{a.warning[warning.kind]}</Badge>{" "}
                  <bdi>{warning.detail}</bdi>
                  {warning.executionId && (
                    <>
                      {" "}
                      <Link
                        href={`/admin/agents/executions/${warning.executionId}`}
                        className="text-accent underline underline-offset-4"
                      >
                        {copy.approvals.openExecution}
                      </Link>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="facts-title" className="mt-8">
          <Heading level={2} size="h2" id="facts-title">
            {a.facts}
          </Heading>
          <dl className="border-line bg-surface rounded-card mt-3 grid gap-x-6 gap-y-4 border p-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-ink-muted">{a.implementation}</dt>
              <dd>{copy.implementation[agent.implementationStatus]}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.runtime}</dt>
              <dd>{copy.runtime[agent.runtimeStatus ?? "none"]}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.control}</dt>
              <dd>
                {agent.controlState === "active"
                  ? a.controlActive
                  : agent.controlState === "pause_requested"
                    ? a.controlPauseRequested
                    : a.controlPaused}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.runtimeLabel}</dt>
              <dd>
                {agent.runtimeLabel ? <bdi>{agent.runtimeLabel}</bdi> : dash}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.connectedAt}</dt>
              <dd>
                {agent.connectedAt ? (
                  <Time value={agent.connectedAt} format={format} />
                ) : (
                  dash
                )}
              </dd>
            </div>
            {agent.pausedAt && (
              <div>
                <dt className="text-ink-muted">{a.pausedAt}</dt>
                <dd>
                  <Time value={agent.pausedAt} format={format} />
                </dd>
              </div>
            )}
            {agent.disabledAt && (
              <div>
                <dt className="text-ink-muted">{a.disabledAt}</dt>
                <dd>
                  <Time value={agent.disabledAt} format={format} />
                </dd>
              </div>
            )}
            <div>
              <dt className="text-ink-muted">{a.lastActivity}</dt>
              <dd>
                {agent.lastActivityAt ? (
                  <Time value={agent.lastActivityAt} format={format} />
                ) : (
                  copy.directory.never
                )}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.lastSuccess}</dt>
              <dd>
                {agent.lastSuccessAt ? (
                  <Time value={agent.lastSuccessAt} format={format} />
                ) : (
                  copy.directory.never
                )}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{copy.directory.approvals}</dt>
              <dd className="tabular-nums">
                {format.number(agent.pendingApprovals)}
              </dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="current-title" className="mt-8">
          <Heading level={2} size="h2" id="current-title">
            {a.currentTask}
          </Heading>
          {agent.currentTask ? (
            <p className="mt-3 text-sm">
              <Link
                href={`/admin/agents/executions/${agent.currentTask.executionId}`}
                className="text-accent underline underline-offset-4"
              >
                <bdi>{agent.currentTask.description}</bdi>
              </Link>
              {agent.currentTask.currentStep && (
                <span className="text-ink-muted">
                  {" · "}
                  {copy.execution.currentStep}:{" "}
                  <bdi>{agent.currentTask.currentStep}</bdi>
                </span>
              )}
            </p>
          ) : (
            <p className="text-ink-muted mt-3 text-sm">{a.noCurrentTask}</p>
          )}
        </section>

        <section aria-labelledby="controls-title" className="mt-8">
          <Heading level={2} size="h2" id="controls-title">
            {a.controls}
          </Heading>
          <p className="text-ink-muted mt-2 max-w-3xl text-sm">
            {a.controlsLead}
          </p>
          <div className="mt-4">
            <AgentControls
              agentKey={agent.key}
              agentName={name}
              implementationStatus={agent.implementationStatus}
              controlState={agent.controlState}
              locale={locale}
            />
          </div>
        </section>

        <section aria-labelledby="resp-title" className="mt-8">
          <Heading level={2} size="h2" id="resp-title">
            {a.responsibilities}
          </Heading>
          <ul className="mt-3 max-w-3xl list-disc space-y-1 ps-5 text-sm">
            {responsibilities.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="perm-title" className="mt-8 space-y-6">
          <div>
            <Heading level={2} size="h2" id="perm-title">
              {a.tools}
            </Heading>
            <p className="text-ink-muted mt-2 mb-3 max-w-3xl text-sm">
              {a.toolsHint}
            </p>
            <List items={agent.permittedTools} empty={a.none} />
          </div>
          <div>
            <Heading level={3} size="h3">
              {a.integrations}
            </Heading>
            <div className="mt-2">
              <List items={agent.integrations} empty={a.none} />
            </div>
          </div>
          <div>
            <Heading level={3} size="h3">
              {a.approvalActions}
            </Heading>
            <p className="text-ink-muted mt-2 mb-3 max-w-3xl text-sm">
              {a.approvalActionsHint}
            </p>
            <List items={agent.approvalActions} empty={a.none} />
          </div>
        </section>

        <section aria-labelledby="errors-title" className="mt-8">
          <Heading level={2} size="h2" id="errors-title">
            {a.errors}
          </Heading>
          {agent.recentErrors.length === 0 ? (
            <p className="text-ink-muted mt-3 text-sm">{a.noErrors}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {agent.recentErrors.map((error) => (
                <li
                  key={`${error.executionId}-${error.at.toISOString()}`}
                  className="border-line bg-surface rounded-card border p-3 text-sm"
                >
                  <span className="text-ink-muted">
                    <Time value={error.at} format={format} />
                    {" · "}
                    {a.attempt} {format.number(error.attempt)}
                    {" · "}
                  </span>
                  <bdi className="break-words">{error.message}</bdi>{" "}
                  <Link
                    href={`/admin/agents/executions/${error.executionId}`}
                    className="text-accent underline underline-offset-4"
                  >
                    {copy.approvals.openExecution}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="recent-title" className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <Heading level={2} size="h2" id="recent-title">
              {a.recentExecutions}
            </Heading>
            <Link
              href={`/admin/agents/history?agent=${encodeURIComponent(agent.key)}`}
              className="text-accent text-sm underline underline-offset-4"
            >
              {copy.activity.viewAll}
            </Link>
          </div>
          <div className="mt-3">
            {recent.items.length === 0 ? (
              <EmptyState icon="clock" title={a.noExecutions} />
            ) : (
              <ExecutionList
                executions={recent.items}
                locale={locale}
                format={format}
                showAgent={false}
              />
            )}
          </div>
        </section>
      </Container>
    </main>
  );
}
