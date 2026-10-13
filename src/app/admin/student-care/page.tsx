import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { makeFormat } from "@/components/admin/agents/format";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { Time } from "@/components/admin/agents/time";
import { CARE_COPY } from "@/components/admin/student-care/care-copy";
import { CareTaskActions } from "@/components/admin/student-care/CareTaskActions";
import { STAGE_LABEL } from "@/components/journey/journey-labels";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { currentLocale } from "@/lib/locale-server";
import {
  CARE_TASK_STATUSES,
  type CareTaskKind,
  type CareTaskStatus,
} from "@/server/domain/student-care";
import { CareTaskService } from "@/server/services/care-task.service";

export const dynamic = "force-dynamic";

const care = new CareTaskService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: CARE_COPY[await currentLocale()].title };
}

const TONE: Record<CareTaskStatus, BadgeTone> = {
  open: "accent",
  done: "success",
  dismissed: "neutral",
};

/** Care tasks, newest first. Filter by status in the address. */
export default async function StudentCareAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { actor, locale } = await requireAdminPage("/admin/student-care");
  const copy = CARE_COPY[locale];
  const format = makeFormat(locale);
  const raw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = CARE_TASK_STATUSES.find((s) => s === raw);
  const list = await loadOrFail(() => care.list(actor, { status }));

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-4xl py-8 sm:py-12">
        <AdminNav current="student-care" locale={locale} />
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>

        <section aria-labelledby="checks-heading" className="mt-8">
          <h2 id="checks-heading" className="text-h3 font-semibold">
            {copy.checksTitle}
          </h2>
          <ul className="mt-3 list-disc ps-5 text-sm leading-relaxed">
            {copy.checks.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="list-heading" className="mt-10">
          <h2 id="list-heading" className="text-h3 font-semibold">
            {copy.listTitle}
          </h2>
          <nav
            aria-label={copy.filter}
            className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          >
            {[undefined, ...CARE_TASK_STATUSES].map((s) => (
              <Link
                key={s ?? "all"}
                href={
                  s ? `/admin/student-care?status=${s}` : "/admin/student-care"
                }
                aria-current={s === status ? "page" : undefined}
                className={`inline-flex min-h-11 items-center underline-offset-4 ${s === status ? "font-medium underline" : "text-ink-muted"}`}
              >
                {s ? copy.status[s] : copy.all}
              </Link>
            ))}
          </nav>

          {!list.ok ? (
            <ErrorState className="mt-6" locale={locale} />
          ) : list.value.length === 0 ? (
            <EmptyState className="mt-6" icon="search" title={copy.none} />
          ) : (
            <ul className="mt-4 space-y-4">
              {list.value.map((task) => {
                const st = task.status as CareTaskStatus;
                const stage = STAGE_LABEL[locale][task.stage];
                return (
                  <Card
                    as="li"
                    key={task.id}
                    className="p-5"
                    data-care-task={task.id}
                    data-status={st}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge tone={TONE[st]}>{copy.status[st]}</Badge>
                      <span className="text-ink-muted">
                        {copy.opened}{" "}
                        <Time value={task.createdAt} format={format} />
                      </span>
                      {task.closedAt && (
                        <span className="text-ink-muted">
                          {copy.closed}{" "}
                          <Time value={task.closedAt} format={format} />
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-base font-semibold">
                      {stage}: {copy.kind[task.kind as CareTaskKind]}
                    </h3>
                    <p className="text-ink-muted text-sm">
                      {copy.application}{" "}
                      <bdi className="tabular-nums">
                        {task.applicationReference}
                      </bdi>
                    </p>
                    <h4 className="mt-3 text-sm font-semibold">
                      {copy.draftTitle}
                    </h4>
                    <p className="mt-1 text-sm leading-relaxed">
                      <bdi>{task.draft}</bdi>
                    </p>
                    <p className="text-ink-muted mt-1 text-sm">
                      {copy.draftNote}
                    </p>
                    {task.closedNote && (
                      <p className="text-ink-muted mt-2 text-sm">
                        {copy.note}: <bdi>{task.closedNote}</bdi>
                      </p>
                    )}
                    {st === "open" && (
                      <CareTaskActions
                        id={task.id}
                        label={`${stage} ${task.applicationReference}`}
                        locale={locale}
                      />
                    )}
                  </Card>
                );
              })}
            </ul>
          )}
        </section>
      </Container>
    </main>
  );
}
