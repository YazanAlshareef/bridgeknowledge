import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { ADMIN_SUPPORT_COPY } from "@/components/admin/support/admin-support-copy";
import { CaseUpdate } from "@/components/admin/support/CaseUpdate";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { currentLocale } from "@/lib/locale-server";
import { SUPPORT_CASE_STATUSES } from "@/server/domain/knowledge";
import { SupportCaseService } from "@/server/services/support-case.service";

export const dynamic = "force-dynamic";

const cases = new SupportCaseService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: ADMIN_SUPPORT_COPY[await currentLocale()].support.title };
}

/** Questions customers sent to staff. Newest first; filter by status in the address. */
export default async function SupportAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { actor, locale } = await requireAdminPage("/admin/support");
  const copy = ADMIN_SUPPORT_COPY[locale].support;
  const raw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = SUPPORT_CASE_STATUSES.find((s) => s === raw);
  const date = new Intl.DateTimeFormat(
    locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "UTC",
    },
  );
  const loaded = await loadOrFail(() => cases.listAll(actor, status));

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-4xl py-8 sm:py-12">
        <AdminNav current="support" locale={locale} />
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>

        <nav
          aria-label={copy.filter}
          className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-sm"
        >
          {[undefined, ...SUPPORT_CASE_STATUSES].map((s) => (
            <Link
              key={s ?? "all"}
              href={s ? `/admin/support?status=${s}` : "/admin/support"}
              aria-current={s === status ? "page" : undefined}
              className={`inline-flex min-h-11 items-center underline-offset-4 ${s === status ? "font-medium underline" : "text-ink-muted"}`}
            >
              {s ? copy.statuses[s] : copy.all}
            </Link>
          ))}
        </nav>

        {!loaded.ok ? (
          <ErrorState className="mt-6" locale={locale} />
        ) : loaded.value.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon="message-square"
            title={copy.none}
          />
        ) : (
          <ul className="mt-6 space-y-4">
            {loaded.value.map(({ case: c, email }) => (
              <Card as="li" key={c.id} className="p-5" data-case={c.reference}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-mono text-xs">
                    <bdi dir="ltr">{c.reference}</bdi>
                  </span>
                  <Badge tone={c.status === "open" ? "warning" : "neutral"}>
                    {copy.statuses[c.status]}
                  </Badge>
                  <span className="text-ink-muted">
                    {date.format(c.createdAt)} UTC
                  </span>
                </div>
                <p className="text-ink-muted mt-1 text-sm">
                  {copy.from} <bdi>{email}</bdi>
                  {c.applicationId && <> · {copy.application}</>}
                </p>
                <p className="mt-3 text-sm break-words whitespace-pre-wrap">
                  <bdi>{c.message}</bdi>
                </p>
                <CaseUpdate
                  id={c.id}
                  status={c.status}
                  note={c.resolutionNote}
                  reference={c.reference}
                  locale={locale}
                />
              </Card>
            ))}
          </ul>
        )}
      </Container>
    </main>
  );
}
