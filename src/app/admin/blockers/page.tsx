import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { makeFormat } from "@/components/admin/agents/format";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { Time } from "@/components/admin/agents/time";
import { BlockerStatusForm } from "@/components/admin/runtime/BlockerStatusForm";
import { RUNTIME_COPY } from "@/components/admin/runtime/runtime-copy";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { currentLocale } from "@/lib/locale-server";
import {
  BLOCKER_STATUSES,
  isOpenBlocker,
  type BlockerStatus,
} from "@/server/domain/agent-runtime";
import { ProjectBlockerService } from "@/server/services/project-blocker.service";

export const dynamic = "force-dynamic";

const blockers = new ProjectBlockerService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: RUNTIME_COPY[await currentLocale()].blockers.title };
}

const STATUS_TONE: Record<BlockerStatus, BadgeTone> = {
  open: "danger",
  workaround_available: "warning",
  waiting_for_owner: "warning",
  waiting_for_provider: "warning",
  resolved: "success",
  not_applicable: "neutral",
};

/** The blocker register: searchable, filterable by status, and open items first by key. */
export default async function BlockersAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { actor, locale } = await requireAdminPage("/admin/blockers");
  const copy = RUNTIME_COPY[locale].blockers;
  const format = makeFormat(locale);
  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const q = first(params.q)?.slice(0, 100) ?? "";
  const statusParam = first(params.status);
  const status = BLOCKER_STATUSES.find((s) => s === statusParam);
  const openOnly = first(params.open) === "1";

  // Seeding is idempotent and never edits an existing row.
  await blockers.ensureKnown(actor).catch(() => 0);
  const loaded = await loadOrFail(() =>
    blockers.list(actor, { q: q || undefined, status, openOnly }),
  );

  const href = (next: { status?: string; open?: boolean }) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (next.status) search.set("status", next.status);
    if (next.open) search.set("open", "1");
    const text = search.toString();
    return text ? `/admin/blockers?${text}` : "/admin/blockers";
  };

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-4xl py-8 sm:py-12">
        <AdminNav current="blockers" locale={locale} />
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>

        <form
          role="search"
          action="/admin/blockers"
          method="get"
          className="mt-6 flex flex-wrap items-end gap-3"
        >
          <div className="min-w-60 flex-1">
            <Input
              label={copy.search}
              name="q"
              type="search"
              defaultValue={q}
              placeholder={copy.searchHint}
              maxLength={100}
            />
          </div>
          {status && <input type="hidden" name="status" value={status} />}
          {openOnly && <input type="hidden" name="open" value="1" />}
          <Button type="submit" variant="secondary">
            {copy.submit}
          </Button>
        </form>

        <nav
          aria-label={copy.change}
          className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm"
        >
          <Link
            href={href({})}
            aria-current={!status && !openOnly ? "page" : undefined}
            className={`inline-flex min-h-11 items-center underline-offset-4 ${!status && !openOnly ? "font-medium underline" : "text-ink-muted"}`}
          >
            {copy.all}
          </Link>
          <Link
            href={href({ open: true })}
            aria-current={openOnly && !status ? "page" : undefined}
            className={`inline-flex min-h-11 items-center underline-offset-4 ${openOnly && !status ? "font-medium underline" : "text-ink-muted"}`}
          >
            {copy.openOnly}
          </Link>
          {BLOCKER_STATUSES.map((s) => (
            <Link
              key={s}
              href={href({ status: s })}
              aria-current={status === s ? "page" : undefined}
              className={`inline-flex min-h-11 items-center underline-offset-4 ${status === s ? "font-medium underline" : "text-ink-muted"}`}
            >
              {copy.status[s]}
            </Link>
          ))}
        </nav>

        {!loaded.ok ? (
          <ErrorState className="mt-6" locale={locale} />
        ) : loaded.value.length === 0 ? (
          <EmptyState className="mt-6" icon="search" title={copy.none} />
        ) : (
          <>
            <p role="status" className="text-ink-muted mt-4 text-sm">
              <bdi>{loaded.value.length}</bdi> {copy.count}
            </p>
            <ul className="mt-4 space-y-4">
              {loaded.value.map((b) => {
                const st = b.status as BlockerStatus;
                return (
                  <Card as="li" key={b.id} className="p-5" data-blocker={b.key}>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-mono text-xs">
                        <bdi dir="ltr">{b.key}</bdi>
                      </span>
                      <Badge tone={STATUS_TONE[st]}>{copy.status[st]}</Badge>
                      <Badge>{copy.category[b.category] ?? b.category}</Badge>
                      {!isOpenBlocker(st) && b.resolvedAt && (
                        <Time value={b.resolvedAt} format={format} />
                      )}
                    </div>
                    <h2 className="mt-2 text-base font-semibold">
                      <bdi>{b.title}</bdi>
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed">
                      <bdi>{b.description}</bdi>
                    </p>
                    <dl className="mt-3 grid gap-3 text-sm">
                      {(
                        [
                          [copy.affected, b.affected],
                          [copy.missing, b.missing],
                          [copy.whyNeeded, b.whyNeeded],
                          [copy.canContinue, b.canContinue],
                          [copy.proposed, b.proposedResolution],
                          [copy.ownerAction, b.ownerAction],
                        ] as const
                      ).map(
                        ([term, value]) =>
                          value && (
                            <div key={term}>
                              <dt className="text-ink-muted">{term}</dt>
                              <dd className="mt-0.5">
                                <bdi>{value}</bdi>
                              </dd>
                            </div>
                          ),
                      )}
                      <div>
                        <dt className="text-ink-muted">{copy.blocks}</dt>
                        <dd className="mt-0.5">
                          {b.blocks.length === 0
                            ? "–"
                            : b.blocks
                                .map((x) => copy.block[x] ?? x)
                                .join(locale === "ar" ? "، " : ", ")}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-muted">{copy.updated}</dt>
                        <dd className="mt-0.5">
                          <Time value={b.updatedAt} format={format} />
                        </dd>
                      </div>
                    </dl>
                    <BlockerStatusForm
                      id={b.id}
                      keyLabel={b.key}
                      status={b.status}
                      note={b.statusNote}
                      locale={locale}
                    />
                  </Card>
                );
              })}
            </ul>
          </>
        )}
      </Container>
    </main>
  );
}
