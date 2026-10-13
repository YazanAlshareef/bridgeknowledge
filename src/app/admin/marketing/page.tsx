import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { makeFormat } from "@/components/admin/agents/format";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { Time } from "@/components/admin/agents/time";
import { DraftActions } from "@/components/admin/marketing/DraftActions";
import { MARKETING_COPY } from "@/components/admin/marketing/marketing-copy";
import { MarketingForms } from "@/components/admin/marketing/MarketingForms";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { currentLocale } from "@/lib/locale-server";
import {
  MARKETING_STATUSES,
  type MarketingChannel,
  type MarketingStatus,
} from "@/server/domain/marketing";
import { MarketingService } from "@/server/services/marketing.service";

export const dynamic = "force-dynamic";

const marketing = new MarketingService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: MARKETING_COPY[await currentLocale()].title };
}

const TONE: Record<MarketingStatus, BadgeTone> = {
  draft: "accent",
  approved: "warning",
  published: "success",
  rejected: "neutral",
};

/** Marketing drafts: prepare, write, edit, approve, mark as posted. */
export default async function MarketingAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { actor, locale } = await requireAdminPage("/admin/marketing");
  const copy = MARKETING_COPY[locale];
  const format = makeFormat(locale);
  const raw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = MARKETING_STATUSES.find((s) => s === raw);

  const [list, schoolList] = await Promise.all([
    loadOrFail(() => marketing.list(actor, { status })),
    loadOrFail(() => marketing.listSchools(actor)),
  ]);

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-4xl py-8 sm:py-12">
        <AdminNav current="marketing" locale={locale} />
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>

        {schoolList.ok ? (
          <MarketingForms schools={schoolList.value} locale={locale} />
        ) : (
          <ErrorState className="mt-6" locale={locale} />
        )}

        <section aria-labelledby="list-heading" className="mt-10">
          <h2 id="list-heading" className="text-h3 font-semibold">
            {copy.listTitle}
          </h2>
          <nav
            aria-label={copy.filter}
            className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          >
            {[undefined, ...MARKETING_STATUSES].map((s) => (
              <Link
                key={s ?? "all"}
                href={s ? `/admin/marketing?status=${s}` : "/admin/marketing"}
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
              {list.value.map((d) => {
                const st = d.status as MarketingStatus;
                return (
                  <Card
                    as="li"
                    key={d.id}
                    className="p-5"
                    data-draft={d.id}
                    data-status={st}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge tone={TONE[st]}>{copy.status[st]}</Badge>
                      <span className="text-ink-muted">
                        {copy.channels[d.channel as MarketingChannel]} ·{" "}
                        {copy.languages[d.locale as "en" | "ar"]} ·{" "}
                        {copy.origin[d.origin as "human" | "agent"]}
                      </span>
                    </div>
                    <p className="text-ink-muted mt-2 text-sm">
                      {copy.reference}{" "}
                      <bdi className="tabular-nums">{d.reference}</bdi> ·{" "}
                      {copy.created}{" "}
                      <Time value={d.createdAt} format={format} />
                    </p>
                    {/* The draft is in ITS language, not the page's. */}
                    <h3
                      lang={d.locale}
                      dir={d.locale === "ar" ? "rtl" : "ltr"}
                      className="mt-2 text-base font-semibold"
                    >
                      {d.title}
                    </h3>
                    <p
                      lang={d.locale}
                      dir={d.locale === "ar" ? "rtl" : "ltr"}
                      className="mt-1 text-sm leading-relaxed break-words whitespace-pre-line"
                    >
                      {d.body}
                    </p>
                    {d.violations.length > 0 && (
                      <div className="mt-3 text-sm">
                        <p className="font-medium">{copy.violationsTitle}</p>
                        <ul className="mt-1 list-disc ps-5">
                          {d.violations.map((v) => (
                            <li key={v.rule}>
                              {copy.rules[v.rule] ?? v.label}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {d.decisionNote && (
                      <p className="text-ink-muted mt-2 text-sm">
                        {copy.decisionNote}: <bdi>{d.decisionNote}</bdi>
                      </p>
                    )}
                    <DraftActions
                      id={d.id}
                      reference={d.reference}
                      status={st}
                      title={d.title}
                      body={d.body}
                      violations={d.violations.length}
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
