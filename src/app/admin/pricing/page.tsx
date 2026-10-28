import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { makeFormat } from "@/components/admin/agents/format";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { Time } from "@/components/admin/agents/time";
import { PRICING_COPY } from "@/components/admin/pricing/pricing-copy";
import { ProposalActions } from "@/components/admin/pricing/ProposalActions";
import { ProposalForm } from "@/components/admin/pricing/ProposalForm";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { formatMoney } from "@/lib/format-money";
import { currentLocale } from "@/lib/locale-server";
import {
  PRICE_PROPOSAL_STATUSES,
  type PriceProposalStatus,
} from "@/server/domain/pricing";
import { PriceProposalService } from "@/server/services/price-proposal.service";

export const dynamic = "force-dynamic";

const proposals = new PriceProposalService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: PRICING_COPY[await currentLocale()].title };
}

const TONE: Record<PriceProposalStatus, BadgeTone> = {
  proposed: "accent",
  approved: "warning",
  rejected: "neutral",
  applied: "success",
  withdrawn: "neutral",
  stale: "danger",
};

/** `+12.5%` / `−3%`, from basis points, with the sign said in text. */
function percent(basisPoints: number, locale: string): string {
  const value = basisPoints / 100;
  const text = new Intl.NumberFormat(
    locale === "ar" ? "ar-SA-u-nu-latn" : "en-GB",
    {
      maximumFractionDigits: 1,
    },
  ).format(Math.abs(value));
  return `${value < 0 ? "−" : "+"}${text}%`;
}

/** Price changes: propose, approve, apply. Filter by status in the address. */
export default async function PricingAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { actor, locale } = await requireAdminPage("/admin/pricing");
  const copy = PRICING_COPY[locale];
  const format = makeFormat(locale);
  const raw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = PRICE_PROPOSAL_STATUSES.find((s) => s === raw);

  const [list, courseList] = await Promise.all([
    loadOrFail(() => proposals.list(actor, { status })),
    loadOrFail(() => proposals.listCourses(actor)),
  ]);

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-4xl py-8 sm:py-12">
        <AdminNav current="pricing" locale={locale} />
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>

        <section aria-labelledby="new-heading" className="mt-8">
          <h2 id="new-heading" className="text-h3 font-semibold">
            {copy.newTitle}
          </h2>
          {courseList.ok ? (
            <ProposalForm
              locale={locale}
              courses={courseList.value.map((c) => ({
                id: c.id,
                label: `${c.schoolName}: ${c.name}`,
                currency: c.currency,
                priceMinor: c.priceMinor,
              }))}
            />
          ) : (
            <ErrorState className="mt-3" locale={locale} />
          )}
        </section>

        <section aria-labelledby="list-heading" className="mt-10">
          <h2 id="list-heading" className="text-h3 font-semibold">
            {copy.listTitle}
          </h2>
          <nav
            aria-label={copy.filter}
            className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          >
            {[undefined, ...PRICE_PROPOSAL_STATUSES].map((s) => (
              <Link
                key={s ?? "all"}
                href={s ? `/admin/pricing?status=${s}` : "/admin/pricing"}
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
              {list.value.map((p) => {
                const st = p.status as PriceProposalStatus;
                return (
                  <Card
                    as="li"
                    key={p.id}
                    className="p-5"
                    data-proposal={p.id}
                    data-status={st}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge tone={TONE[st]}>{copy.status[st]}</Badge>
                      {p.large && (
                        <Badge tone="warning">{copy.largeBadge}</Badge>
                      )}
                      <span className="text-ink-muted">
                        {copy.proposedOn}{" "}
                        <Time value={p.createdAt} format={format} />
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-semibold">
                      <bdi>{p.courseName}</bdi>
                    </h3>
                    <p className="text-ink-muted text-sm">
                      <bdi>{p.schoolName}</bdi>
                    </p>
                    <p className="mt-3 text-sm tabular-nums">
                      {copy.from}{" "}
                      <bdi>
                        {formatMoney(p.currentPriceMinor, p.currency, locale)}
                      </bdi>{" "}
                      {copy.to}{" "}
                      <bdi className="font-semibold">
                        {formatMoney(p.proposedPriceMinor, p.currency, locale)}
                      </bdi>{" "}
                      <span className="text-ink-muted">
                        ({copy.change}:{" "}
                        <bdi>{percent(p.basisPoints, locale)}</bdi>)
                      </span>
                    </p>
                    <p className="mt-2 text-sm leading-relaxed">
                      <bdi>{p.reason}</bdi>
                    </p>
                    {p.decisionNote && (
                      <p className="text-ink-muted mt-2 text-sm">
                        {copy.note}: <bdi>{p.decisionNote}</bdi>
                      </p>
                    )}
                    {st === "stale" && (
                      <p className="mt-2 text-sm">{copy.staleNote}</p>
                    )}
                    <ProposalActions
                      id={p.id}
                      courseName={p.courseName}
                      status={st}
                      large={p.large}
                      locale={locale}
                    />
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
