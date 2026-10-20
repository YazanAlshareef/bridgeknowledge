import type { Metadata } from "next";
import Link from "next/link";

import { AgentCard } from "@/components/admin/agents/agent-card";
import { AGENTS_COPY } from "@/components/admin/agents/agents-copy";
import { AdminNav } from "@/components/admin/agents/admin-nav";
import { ApprovalQueue } from "@/components/admin/agents/approval-queue";
import { EventItem } from "@/components/admin/agents/event-item";
import { makeFormat } from "@/components/admin/agents/format";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { IntegrationHealth } from "@/components/admin/agents/integration-health";
import { LiveRefresh } from "@/components/admin/agents/live-refresh";
import { StatRow, type Stat } from "@/components/admin/agents/stat-row";
import { buttonClassName } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Heading } from "@/components/ui/heading";
import { currentLocale } from "@/lib/locale-server";
import { AiAgentApprovalService } from "@/server/services/ai-agent-approval.service";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";
import { AiIntegrationService } from "@/server/services/ai-integration.service";

export const dynamic = "force-dynamic";

const registry = new AiAgentRegistryService();
const approvalsService = new AiAgentApprovalService();
const integrations = new AiIntegrationService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: AGENTS_COPY[await currentLocale()].title };
}

/**
 * The AI Agent Control Room (D-0036): one page for every agent the platform
 * plans or runs. Administrators only; anyone else gets a 404. All figures are
 * read from what agents have reported. Nothing is simulated: with no runtime
 * attached the page says so rather than showing a calm, empty dashboard.
 */
export default async function AgentControlRoomPage() {
  const { actor, locale } = await requireAdminPage("/admin/agents");
  const copy = AGENTS_COPY[locale];
  const format = makeFormat(locale);

  const loaded = await loadOrFail(async () => {
    const [agents, overview, approvals, integrationList] = await Promise.all([
      registry.list(actor),
      registry.overview(actor),
      approvalsService.list(actor, { limit: 50 }),
      integrations.list(actor),
    ]);
    return { agents, overview, approvals, integrationList };
  });

  if (!loaded.ok) {
    return (
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
        <Container className="py-8 sm:py-12">
          <AdminNav current="agents" locale={locale} />
          <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
            {copy.title}
          </h1>
          <ErrorState
            className="mt-8"
            locale={locale}
            title={copy.unavailable.title}
            description={copy.unavailable.body}
            action={
              <Link href="/admin/agents" className={buttonClassName("primary")}>
                {copy.unavailable.retry}
              </Link>
            }
          />
        </Container>
      </main>
    );
  }

  const { agents, overview, approvals, integrationList } = loaded.value;
  const o = copy.overview;
  const none = overview.byImplementation.connected === 0;
  const failed = agents.filter((a) => a.runtimeStatus === "failed").length;
  const paused = agents.filter((a) => a.runtimeStatus === "paused").length;

  const stats: Stat[] = [
    { id: "total", label: o.total, value: format.number(overview.total) },
    {
      id: "running",
      label: o.running,
      value: format.number(overview.counts.running),
    },
    {
      id: "idle",
      label: o.idleOrWaiting,
      value: format.number(overview.counts.idleOrWaiting),
    },
    {
      id: "approval",
      label: o.needsApproval,
      value: format.number(overview.counts.needsApproval),
      href: "#approvals",
      attention: overview.counts.needsApproval > 0,
    },
    {
      id: "attention",
      label: o.failedOrPaused,
      value: format.number(overview.counts.failedOrPaused),
      attention: overview.counts.failedOrPaused > 0,
    },
    {
      id: "none",
      label: o.notRunning,
      value: format.number(overview.counts.notRunning),
      hint: o.notRunningHint,
    },
  ];

  const attention: string[] = [];
  if (overview.pendingApprovals > 0)
    attention.push(copy.attention.approvals(overview.pendingApprovals));
  if (failed > 0) attention.push(copy.attention.failed(failed));
  if (paused > 0) attention.push(copy.attention.paused(paused));

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <AdminNav current="agents" locale={locale} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
              {copy.title}
            </h1>
            <p className="text-ink-muted mt-3 text-base leading-relaxed">
              {copy.lead}
            </p>
          </div>
          <LiveRefresh
            locale={locale}
            latestSeq={overview.latestSeq}
            pendingApprovals={overview.pendingApprovals}
          />
        </div>

        {none && (
          <EmptyState
            className="mt-8"
            icon="info"
            title={copy.none.title}
            description={copy.none.body}
          />
        )}

        <section aria-labelledby="overview-title" className="mt-8">
          <Heading level={2} size="h2" id="overview-title">
            {o.heading}
          </Heading>
          <div className="mt-4">
            <StatRow stats={stats} label={o.heading} />
          </div>
          <p className="text-ink-muted mt-3 text-sm">
            {o.byImplementation}:{" "}
            {(
              Object.entries(overview.byImplementation) as [
                keyof typeof copy.implementation,
                number,
              ][]
            )
              .filter(([, count]) => count > 0)
              .map(
                ([status, count]) =>
                  `${copy.implementation[status]} ${format.number(count)}`,
              )
              .join(" · ")}
          </p>
        </section>

        <section aria-labelledby="attention-title" className="mt-10">
          <Heading level={2} size="h2" id="attention-title">
            {copy.attention.heading}
          </Heading>
          {attention.length === 0 ? (
            <p className="text-ink-muted mt-3 text-sm">
              {copy.attention.nothing}
            </p>
          ) : (
            <ul className="mt-3 list-disc space-y-1 ps-5 text-sm">
              {attention.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </section>

        <div className="mt-10">
          <ApprovalQueue
            approvals={approvals}
            locale={locale}
            format={format}
          />
        </div>

        <section aria-labelledby="directory-title" className="mt-10">
          <Heading level={2} size="h2" id="directory-title">
            {copy.directory.heading}
          </Heading>
          <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {agents.map((agent) => (
              <AgentCard
                key={agent.id}
                agent={agent}
                locale={locale}
                format={format}
              />
            ))}
          </ul>
        </section>

        <IntegrationHealth
          integrations={integrationList}
          locale={locale}
          format={format}
        />

        <section aria-labelledby="activity-title" className="mt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <Heading level={2} size="h2" id="activity-title">
              {copy.activity.heading}
            </Heading>
            <Link
              href="/admin/agents/history"
              className="text-accent text-sm underline underline-offset-4"
            >
              {copy.activity.viewAll}
            </Link>
          </div>
          {overview.recentActivity.length === 0 ? (
            <EmptyState
              className="mt-4"
              icon="clock"
              title={copy.activity.none}
              description={copy.activity.noneHint}
            />
          ) : (
            <ol className="mt-4 max-w-3xl">
              {overview.recentActivity.map((row) => (
                <EventItem
                  key={row.seq}
                  locale={locale}
                  format={format}
                  event={{
                    seq: row.seq,
                    type: row.type,
                    occurredAt: row.occurredAt,
                    summary: row.summary,
                    toolKey: null,
                    integration: null,
                    outcome: row.outcome,
                    actor: null,
                    agentName:
                      locale === "ar" ? row.agentNameAr : row.agentNameEn,
                    executionId: row.executionId,
                  }}
                />
              ))}
            </ol>
          )}
        </section>
      </Container>
    </main>
  );
}
