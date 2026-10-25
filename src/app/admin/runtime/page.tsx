import type { Metadata } from "next";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { makeFormat } from "@/components/admin/agents/format";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { StatRow } from "@/components/admin/agents/stat-row";
import { Time } from "@/components/admin/agents/time";
import { ActionButton } from "@/components/admin/runtime/RuntimeActions";
import { RUNTIME_COPY } from "@/components/admin/runtime/runtime-copy";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { ErrorState } from "@/components/ui/error-state";
import { currentLocale } from "@/lib/locale-server";
import type {
  FindingSeverity,
  JobStatus,
  WorkerStatus,
} from "@/server/domain/agent-runtime";
import { AgentRuntimeOverviewService } from "@/server/services/agent-runtime-overview.service";

export const dynamic = "force-dynamic";

const runtime = new AgentRuntimeOverviewService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: RUNTIME_COPY[await currentLocale()].runtime.title };
}

const WORKER_TONE: Record<WorkerStatus, BadgeTone> = {
  never_run: "warning",
  healthy: "success",
  delayed: "warning",
  stopped: "danger",
};
const JOB_TONE: Record<JobStatus, BadgeTone> = {
  queued: "neutral",
  running: "accent",
  succeeded: "success",
  failed: "danger",
  cancelled: "neutral",
};
const SEVERITY_TONE: Record<FindingSeverity, BadgeTone> = {
  info: "neutral",
  low: "neutral",
  medium: "warning",
  high: "danger",
};

/** `3600` is "1 h". Whole units only; a schedule never needs more. */
function every(
  seconds: number,
  units: { minutes: string; hours: string; days: string },
): string {
  if (seconds % 86400 === 0) return `${seconds / 86400} ${units.days}`;
  if (seconds % 3600 === 0) return `${seconds / 3600} ${units.hours}`;
  return `${Math.round(seconds / 60)} ${units.minutes}`;
}

/** Evidence is counts and reference codes. Shown as plain `key: value` lines. */
function evidenceLines(evidence: unknown): string[] {
  if (!evidence || typeof evidence !== "object") return [];
  return Object.entries(evidence as Record<string, unknown>).map(
    ([key, value]) => {
      const shown = Array.isArray(value)
        ? value.slice(0, 10).join(", ") + (value.length > 10 ? ", …" : "")
        : String(value);
      return `${key}: ${shown}`;
    },
  );
}

/** What the background runtime is doing, from the database and nothing else. */
export default async function RuntimeAdminPage() {
  const { actor, locale } = await requireAdminPage("/admin/runtime");
  const all = RUNTIME_COPY[locale];
  const copy = all.runtime;
  const format = makeFormat(locale);
  const loaded = await loadOrFail(() => runtime.overview(actor));

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-5xl py-8 sm:py-12">
        <AdminNav current="runtime" locale={locale} />
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>

        {!loaded.ok ? (
          <ErrorState className="mt-6" locale={locale} />
        ) : (
          (() => {
            const data = loaded.value;
            const { settings, worker, jobs, model } = data;
            const limits = copy.controls.limits
              .replace("{jobs}", String(settings.maxConcurrentJobs))
              .replace("{agent}", String(settings.maxConcurrentPerAgent));
            return (
              <>
                <section
                  aria-labelledby="worker-heading"
                  className="mt-8"
                  data-section="worker"
                >
                  <h2 id="worker-heading" className="text-h3 font-semibold">
                    {copy.worker.title}
                  </h2>
                  <Card className="mt-3 p-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <Badge
                        tone={WORKER_TONE[worker.status]}
                        className="text-sm"
                      >
                        <span data-worker-status={worker.status}>
                          {copy.worker.status[worker.status]}
                        </span>
                      </Badge>
                      <span className="text-ink-muted text-sm">
                        {copy.worker.lastTick}:{" "}
                        {worker.lastTickAt ? (
                          <Time value={worker.lastTickAt} format={format} />
                        ) : (
                          copy.worker.none
                        )}
                      </span>
                    </div>
                    <p className="mt-3 max-w-3xl text-sm leading-relaxed">
                      {copy.worker.explain[worker.status]}
                    </p>
                    {worker.status === "never_run" && (
                      <p className="text-ink-muted mt-2 text-sm">
                        {copy.worker.scheduler}
                      </p>
                    )}
                  </Card>
                </section>

                <section
                  aria-labelledby="controls-heading"
                  className="mt-8"
                  data-section="controls"
                >
                  <h2 id="controls-heading" className="text-h3 font-semibold">
                    {copy.controls.title}
                  </h2>
                  <Card className="mt-3 p-5">
                    <p
                      className="text-sm"
                      data-paused={settings.paused ? "true" : "false"}
                    >
                      {settings.paused
                        ? copy.controls.pausedNow
                        : copy.controls.runningNow}
                      {settings.paused && settings.pausedAt && (
                        <>
                          {" "}
                          {copy.controls.pausedBy}{" "}
                          <Time value={settings.pausedAt} format={format} />.
                        </>
                      )}
                    </p>
                    <p className="text-ink-muted mt-2 text-sm">{limits}</p>
                    <div className="mt-3">
                      <ActionButton
                        label={
                          settings.paused
                            ? copy.controls.resume
                            : copy.controls.pause
                        }
                        body={{ action: settings.paused ? "resume" : "pause" }}
                        doneText={copy.controls.saved}
                        failedText={copy.controls.failed}
                        variant={settings.paused ? "primary" : "secondary"}
                      />
                    </div>
                    <p className="text-ink-muted mt-3 text-xs">
                      {copy.controls.pauseNote}
                    </p>
                  </Card>
                </section>

                <section
                  aria-labelledby="queue-heading"
                  className="mt-8"
                  data-section="queue"
                >
                  <h2 id="queue-heading" className="text-h3 font-semibold">
                    {copy.queue.label}
                  </h2>
                  <div className="mt-3">
                    <StatRow
                      label={copy.queue.label}
                      stats={[
                        {
                          id: "queued",
                          label: copy.queue.queued,
                          value: format.number(jobs.counts.queued),
                        },
                        {
                          id: "running",
                          label: copy.queue.running,
                          value: format.number(jobs.counts.running),
                        },
                        {
                          id: "succeeded",
                          label: copy.queue.succeeded,
                          value: format.number(jobs.counts.succeeded),
                        },
                        {
                          id: "failed",
                          label: copy.queue.failed,
                          value: format.number(jobs.counts.failed),
                          attention: jobs.counts.failed > 0,
                        },
                        {
                          id: "oldest",
                          label: copy.queue.oldest,
                          value:
                            jobs.oldestDueAgeSeconds === null
                              ? "–"
                              : `${format.number(Math.floor(jobs.oldestDueAgeSeconds / 60))} ${copy.queue.minutes}`,
                          attention:
                            jobs.oldestDueAgeSeconds !== null &&
                            jobs.oldestDueAgeSeconds > 900,
                        },
                        {
                          id: "expired",
                          label: copy.queue.expired,
                          value: format.number(jobs.expiredLeases),
                          attention: jobs.expiredLeases > 0,
                        },
                      ]}
                    />
                  </div>
                </section>

                <section
                  aria-labelledby="model-heading"
                  className="mt-8"
                  data-section="model"
                >
                  <h2 id="model-heading" className="text-h3 font-semibold">
                    {copy.model.title}
                  </h2>
                  <Card className="mt-3 p-5">
                    <p className="text-sm">
                      {model.configured
                        ? copy.model.configured
                        : copy.model.notConfigured}
                    </p>
                    <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-ink-muted">{copy.model.calls}</dt>
                        <dd className="tabular-nums">
                          {format.number(model.today.calls)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-muted">{copy.model.failed}</dt>
                        <dd className="tabular-nums">
                          {format.number(model.today.failed)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-muted">{copy.model.tokens}</dt>
                        <dd className="tabular-nums">
                          <bdi>
                            {format.number(model.today.inputTokens)} /{" "}
                            {format.number(model.today.outputTokens)}
                          </bdi>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-muted">{copy.model.cost}</dt>
                        <dd className="tabular-nums">
                          {model.today.costMicroUsd === null ? (
                            copy.model.notEstimated
                          ) : (
                            <bdi>
                              ${format.microUsd(model.today.costMicroUsd)}
                            </bdi>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-muted">{copy.model.limit}</dt>
                        <dd className="tabular-nums">
                          {format.number(model.dailyTokenLimit)}
                          {model.dailyTokenLimitIsDefault && (
                            <span className="text-ink-muted">
                              {" "}
                              {copy.model.limitIsDefault}
                            </span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </Card>
                </section>

                <section
                  aria-labelledby="findings-heading"
                  className="mt-8"
                  data-section="findings"
                >
                  <h2 id="findings-heading" className="text-h3 font-semibold">
                    {copy.findings.title}
                  </h2>
                  <p className="text-ink-muted mt-1 max-w-3xl text-sm">
                    {copy.findings.lead}
                  </p>
                  {data.findings.open.length === 0 ? (
                    <p className="mt-3 text-sm" data-empty="findings">
                      {copy.findings.none}
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {data.findings.open.map((f) => (
                        <Card
                          as="li"
                          key={f.id}
                          className="p-4"
                          data-finding={f.dedupeKey}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              tone={
                                SEVERITY_TONE[f.severity as FindingSeverity]
                              }
                            >
                              {
                                copy.findings.severity[
                                  f.severity as FindingSeverity
                                ]
                              }
                            </Badge>
                            <Badge>
                              {
                                copy.findings.status[
                                  f.status as keyof typeof copy.findings.status
                                ]
                              }
                            </Badge>
                            <span className="text-sm font-medium">
                              {f.title}
                            </span>
                          </div>
                          <p className="mt-2 text-sm leading-relaxed">
                            {f.detail}
                          </p>
                          <p className="text-ink-muted mt-2 text-xs">
                            {copy.findings.seen.replace(
                              "{n}",
                              String(f.occurrences),
                            )}{" "}
                            <Time value={f.lastSeenAt} format={format} />
                          </p>
                          {evidenceLines(f.evidence).length > 0 && (
                            <details className="mt-2 text-xs">
                              <summary className="cursor-pointer">
                                {copy.findings.evidence}
                              </summary>
                              <ul className="text-ink-muted mt-1 space-y-0.5">
                                {evidenceLines(f.evidence).map((line) => (
                                  <li key={line}>
                                    <bdi dir="ltr">{line}</bdi>
                                  </li>
                                ))}
                              </ul>
                            </details>
                          )}
                          <div className="mt-3 flex flex-wrap gap-2">
                            {f.status === "open" && (
                              <ActionButton
                                label={copy.findings.acknowledge}
                                ariaLabel={`${copy.findings.acknowledge}: ${f.title}`}
                                body={{
                                  action: "finding",
                                  id: f.id,
                                  status: "acknowledged",
                                }}
                                doneText={copy.controls.saved}
                                failedText={copy.controls.failed}
                              />
                            )}
                            <ActionButton
                              label={copy.findings.resolve}
                              ariaLabel={`${copy.findings.resolve}: ${f.title}`}
                              body={{
                                action: "finding",
                                id: f.id,
                                status: "resolved",
                              }}
                              doneText={copy.controls.saved}
                              failedText={copy.controls.failed}
                            />
                            <ActionButton
                              label={copy.findings.dismiss}
                              ariaLabel={`${copy.findings.dismiss}: ${f.title}`}
                              body={{
                                action: "finding",
                                id: f.id,
                                status: "dismissed",
                              }}
                              doneText={copy.controls.saved}
                              failedText={copy.controls.failed}
                              variant="ghost"
                            />
                          </div>
                        </Card>
                      ))}
                    </ul>
                  )}
                </section>

                <section
                  aria-labelledby="schedules-heading"
                  className="mt-8"
                  data-section="schedules"
                >
                  <h2 id="schedules-heading" className="text-h3 font-semibold">
                    {copy.schedules.title}
                  </h2>
                  {data.schedules.length === 0 ? (
                    <p className="mt-3 text-sm" data-empty="schedules">
                      {copy.schedules.none}
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {data.schedules.map((s) => (
                        <Card
                          as="li"
                          key={s.key}
                          className="p-4"
                          data-schedule={s.key}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs">
                              <bdi dir="ltr">{s.key}</bdi>
                            </span>
                            <Badge tone={s.enabled ? "success" : "neutral"}>
                              {s.enabled
                                ? copy.schedules.enabled
                                : copy.schedules.disabled}
                            </Badge>
                          </div>
                          <p className="mt-2 text-sm">{s.description}</p>
                          <p className="text-ink-muted mt-2 text-xs">
                            {copy.schedules.every}{" "}
                            <bdi>{every(s.intervalSeconds, copy.units)}</bdi>
                            {" · "}
                            {copy.schedules.next}:{" "}
                            <Time value={s.nextRunAt} format={format} />
                            {" · "}
                            {copy.schedules.last}:{" "}
                            {s.lastEnqueuedAt ? (
                              <Time value={s.lastEnqueuedAt} format={format} />
                            ) : (
                              copy.schedules.never
                            )}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <ActionButton
                              label={copy.schedules.runNow}
                              ariaLabel={`${copy.schedules.runNow}: ${s.key}`}
                              body={{ action: "run_schedule", key: s.key }}
                              doneText={copy.schedules.queuedNow}
                              failedText={copy.controls.failed}
                            />
                            <ActionButton
                              label={
                                s.enabled
                                  ? copy.schedules.disable
                                  : copy.schedules.enable
                              }
                              ariaLabel={`${s.enabled ? copy.schedules.disable : copy.schedules.enable}: ${s.key}`}
                              body={{
                                action: "schedule",
                                key: s.key,
                                enabled: !s.enabled,
                              }}
                              doneText={copy.controls.saved}
                              failedText={copy.controls.failed}
                              variant="ghost"
                            />
                          </div>
                        </Card>
                      ))}
                    </ul>
                  )}
                </section>

                <section
                  aria-labelledby="jobs-heading"
                  className="mt-8"
                  data-section="jobs"
                >
                  <h2 id="jobs-heading" className="text-h3 font-semibold">
                    {copy.jobs.title}
                  </h2>
                  {data.recentJobs.length === 0 ? (
                    <p className="mt-3 text-sm" data-empty="jobs">
                      {copy.jobs.none}
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {data.recentJobs.map((j) => (
                        <Card
                          as="li"
                          key={j.id}
                          className="p-4"
                          data-job={j.kind}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={JOB_TONE[j.status as JobStatus]}>
                              {copy.jobs.status[j.status as JobStatus]}
                            </Badge>
                            <span className="font-mono text-xs">
                              <bdi dir="ltr">{j.kind}</bdi>
                            </span>
                            <span className="text-ink-muted text-xs">
                              {j.agentKey ? (
                                <bdi dir="ltr">{j.agentKey}</bdi>
                              ) : (
                                copy.jobs.systemJob
                              )}
                              {" · "}
                              {copy.jobs.attempts} {j.attempts}/{j.maxAttempts}
                              {" · "}
                              <Time value={j.createdAt} format={format} />
                            </span>
                          </div>
                          {j.lastError && (
                            <p className="mt-2 text-sm">
                              {copy.jobs.error}: <bdi>{j.lastError}</bdi>
                            </p>
                          )}
                          {j.resultSummary && (
                            <p className="text-ink-muted mt-2 text-sm">
                              {copy.jobs.result}: <bdi>{j.resultSummary}</bdi>
                            </p>
                          )}
                          {j.cancelRequestedAt && j.status === "running" && (
                            <p className="mt-2 text-sm">
                              {copy.jobs.cancelAsked}
                            </p>
                          )}
                          <div className="mt-3 flex flex-wrap gap-2">
                            {(j.status === "queued" ||
                              (j.status === "running" &&
                                !j.cancelRequestedAt)) && (
                              <ActionButton
                                label={copy.jobs.cancel}
                                ariaLabel={`${copy.jobs.cancel}: ${j.kind}`}
                                body={{ action: "cancel_job", id: j.id }}
                                doneText={copy.controls.saved}
                                failedText={copy.controls.failed}
                                variant="ghost"
                              />
                            )}
                            {(j.status === "failed" ||
                              j.status === "cancelled") && (
                              <ActionButton
                                label={copy.jobs.retry}
                                ariaLabel={`${copy.jobs.retry}: ${j.kind}`}
                                body={{ action: "retry_job", id: j.id }}
                                doneText={copy.controls.saved}
                                failedText={copy.controls.failed}
                              />
                            )}
                          </div>
                        </Card>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            );
          })()
        )}
      </Container>
    </main>
  );
}
