import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { ADMISSIONS_COPY } from "@/components/admissions/admissions-copy";
import { EnquiryActions } from "@/components/admissions/EnquiryActions";
import { PrepareForm } from "@/components/admissions/PrepareForm";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { currentLocale } from "@/lib/locale-server";
import { ENQUIRY_STATUSES } from "@/server/domain/admissions";
import {
  AdmissionsService,
  enquiryTextHash,
} from "@/server/services/admissions.service";

export const dynamic = "force-dynamic";

const admissions = new AdmissionsService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: ADMISSIONS_COPY[await currentLocale()].metaTitle };
}

/** Draft enquiries to colleges: review, approve, record what staff sent and what came back. */
export default async function AdmissionsAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { actor, locale } = await requireAdminPage("/admin/admissions");
  const copy = ADMISSIONS_COPY[locale];
  const raw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = ENQUIRY_STATUSES.find((s) => s === raw);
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
  const loaded = await loadOrFail(() => admissions.list(actor, status));

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-4xl py-8 sm:py-12">
        <AdminNav current="admissions" locale={locale} />
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>
        <p className="text-ink-muted mt-2 text-sm">{copy.english}</p>
        <p className="text-ink-muted mt-1 text-sm">{copy.noContact}</p>

        <PrepareForm locale={locale} />

        <nav
          aria-label={copy.filter}
          className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-sm"
        >
          {[undefined, ...ENQUIRY_STATUSES].map((s) => (
            <Link
              key={s ?? "all"}
              href={s ? `/admin/admissions?status=${s}` : "/admin/admissions"}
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
          <>
            {loaded.value.length >= 200 && (
              <p role="status" className="text-warning mt-4 text-sm">
                {copy.capped}
              </p>
            )}
            <ul className="mt-6 space-y-4">
              {loaded.value.map(
                ({
                  enquiry: e,
                  applicationReference,
                  schoolName,
                  courseName,
                }) => (
                  <Card
                    as="li"
                    key={e.id}
                    className="p-5"
                    data-enquiry={e.reference}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-mono text-xs">
                        <bdi dir="ltr">{e.reference}</bdi>
                      </span>
                      <Badge
                        tone={e.status === "needs_info" ? "warning" : "neutral"}
                      >
                        {copy.statuses[e.status]}
                      </Badge>
                      <span className="text-ink-muted">
                        {date.format(e.createdAt)} UTC
                      </span>
                    </div>
                    <p className="text-ink-muted mt-1 text-sm">
                      {copy.from}{" "}
                      <span className="font-mono text-xs">
                        <bdi dir="ltr">{applicationReference}</bdi>
                      </span>{" "}
                      · <bdi>{schoolName}</bdi> · <bdi>{courseName}</bdi>
                    </p>
                    {e.flags.length > 0 && (
                      <div className="mt-3">
                        <p className="text-sm font-medium">
                          {copy.flagsHeading}
                        </p>
                        <ul className="mt-1 list-disc ps-5 text-sm">
                          {e.flags.map((f) => (
                            <li key={f}>{copy.flags[f] ?? f}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {e.status === "sent" ||
                    e.status === "response_received" ||
                    e.status === "closed" ? (
                      <div className="mt-3 text-sm">
                        <p className="font-medium">
                          <bdi dir="ltr">{e.subject}</bdi>
                        </p>
                        <p className="text-ink-muted mt-1 break-words whitespace-pre-wrap">
                          <bdi dir="ltr">{e.body}</bdi>
                        </p>
                      </div>
                    ) : null}
                    {e.approvedAt && (
                      <p className="text-ink-muted mt-2 text-sm">
                        {copy.approvedBy} {date.format(e.approvedAt)} UTC
                        {e.acknowledgementNote && (
                          <>
                            {" "}
                            · <bdi>{e.acknowledgementNote}</bdi>
                          </>
                        )}
                      </p>
                    )}
                    {e.sentAt && (
                      <p className="text-ink-muted mt-1 text-sm">
                        {copy.sentLabel} {date.format(e.sentAt)} UTC ·{" "}
                        <bdi>{e.sentNote}</bdi>
                      </p>
                    )}
                    {e.responseAt && (
                      <p className="mt-1 text-sm">
                        {copy.responseLabel}: <bdi>{e.responseNote}</bdi>
                      </p>
                    )}
                    <EnquiryActions
                      id={e.id}
                      reference={e.reference}
                      status={e.status}
                      hasFlags={e.flags.length > 0}
                      subject={e.subject}
                      body={e.body}
                      textHash={enquiryTextHash(e)}
                      locale={locale}
                    />
                  </Card>
                ),
              )}
            </ul>
          </>
        )}
      </Container>
    </main>
  );
}
