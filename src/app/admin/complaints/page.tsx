import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { COMPLAINTS_COPY } from "@/components/complaints/complaints-copy";
import { ComplaintUpdate } from "@/components/complaints/ComplaintUpdate";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import { currentLocale } from "@/lib/locale-server";
import { COMPLAINT_STATUSES } from "@/server/domain/complaints";
import { ComplaintService } from "@/server/services/complaint.service";

export const dynamic = "force-dynamic";

const complaints = new ComplaintService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: COMPLAINTS_COPY[await currentLocale()].admin.title };
}

/** Complaints, most serious first. Filter by status in the address. */
export default async function ComplaintsAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { actor, locale } = await requireAdminPage("/admin/complaints");
  const all = COMPLAINTS_COPY[locale];
  const copy = all.admin;
  const raw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = COMPLAINT_STATUSES.find((s) => s === raw);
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
  const loaded = await loadOrFail(() => complaints.listAll(actor, status));
  const attention = await complaints
    .countNeedingAttention(actor)
    .catch(() => 0);

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-4xl py-8 sm:py-12">
        <AdminNav current="complaints" locale={locale} />
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>

        {attention > 0 && (
          <p
            role="status"
            data-attention={attention}
            className="border-line bg-surface-sunken rounded-card mt-6 border p-3 text-sm font-medium"
          >
            <bdi>{attention}</bdi> {copy.attention}
          </p>
        )}

        <nav
          aria-label={copy.filter}
          className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-sm"
        >
          {[undefined, ...COMPLAINT_STATUSES].map((s) => (
            <Link
              key={s ?? "all"}
              href={s ? `/admin/complaints?status=${s}` : "/admin/complaints"}
              aria-current={s === status ? "page" : undefined}
              className={`inline-flex min-h-11 items-center underline-offset-4 ${s === status ? "font-medium underline" : "text-ink-muted"}`}
            >
              {s ? all.mine.status[s] : copy.all}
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
          <>
            {loaded.value.length >= 200 && (
              <p role="status" className="text-warning mt-4 text-sm">
                {copy.capped}
              </p>
            )}
            <ul className="mt-6 space-y-4">
              {loaded.value.map(({ complaint: c, email, ageDays }) => (
                <Card
                  as="li"
                  key={c.id}
                  className="p-5"
                  data-complaint={c.reference}
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono text-xs">
                      <bdi dir="ltr">{c.reference}</bdi>
                    </span>
                    <Badge
                      tone={
                        c.severity === "urgent" || c.severity === "high"
                          ? "danger"
                          : "neutral"
                      }
                    >
                      {copy.severities[c.severity]}
                    </Badge>
                    <Badge tone="neutral">{copy.categories[c.category]}</Badge>
                    <Badge tone={c.status === "new" ? "warning" : "neutral"}>
                      {all.mine.status[c.status]}
                    </Badge>
                    <span className="text-ink-muted">
                      {date.format(c.createdAt)} UTC
                    </span>
                  </div>
                  <p className="text-ink-muted mt-1 text-sm">
                    {copy.from} <bdi>{email}</bdi>
                    {c.applicationId && <> · {copy.application}</>}
                    {c.escalated && <> · {copy.escalated}</>}
                    {c.status !== "resolved" && c.status !== "closed" && (
                      <>
                        {" "}
                        · {copy.openFor}{" "}
                        {locale === "ar" ? (
                          arabicCount(ageDays, ARABIC_NOUNS.day)
                        ) : (
                          <>
                            <bdi>{ageDays}</bdi> {copy.days}
                          </>
                        )}
                      </>
                    )}
                  </p>
                  <p className="mt-3 text-sm break-words whitespace-pre-wrap">
                    <bdi>{c.message}</bdi>
                  </p>
                  <p className="text-ink-muted mt-3 text-sm font-medium">
                    {copy.draft}
                  </p>
                  <p className="text-ink-muted mt-1 text-sm break-words whitespace-pre-wrap">
                    <bdi>{c.draftReply ?? copy.noDraft}</bdi>
                  </p>
                  <ComplaintUpdate
                    id={c.id}
                    status={c.status}
                    severity={c.severity}
                    category={c.category}
                    note={c.resolutionNote}
                    draft={c.draftReply}
                    reference={c.reference}
                    locale={locale}
                  />
                </Card>
              ))}
            </ul>
          </>
        )}
      </Container>
    </main>
  );
}
