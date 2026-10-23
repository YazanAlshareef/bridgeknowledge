import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { COMPLAINTS_COPY } from "@/components/complaints/complaints-copy";
import { ComplaintForm } from "@/components/complaints/ComplaintForm";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import { pageMetadata } from "@/components/seo/page-metadata";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { localizedHref } from "@/lib/locale-path";
import { NO_INDEX } from "@/lib/seo";
import { ApplicationService } from "@/server/services/application.service";
import { ComplaintService } from "@/server/services/complaint.service";

export const dynamic = "force-dynamic";

const apps = new ApplicationService();
const complaints = new ComplaintService();

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  return pageMetadata({
    locale,
    path: "/complaints",
    title: COMPLAINTS_COPY[locale].metaTitle,
    robots: NO_INDEX,
  });
}

/** Make a complaint and see where it stands (D-0039). Needs an account. */
export default async function ComplaintsPage() {
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  if (actor.kind !== "user") {
    redirect(
      localizedHref(
        `/login?next=${localizedHref("/complaints", locale)}`,
        locale,
      ),
    );
  }
  const copy = COMPLAINTS_COPY[locale];
  const [list, mine] = await Promise.all([
    apps.listForActor(actor).catch(() => []),
    complaints.listMine(actor).catch(() => []),
  ]);
  const date = new Intl.DateTimeFormat(
    locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB",
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
  );

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-3xl py-8 sm:py-12">
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 text-base leading-relaxed">
          {copy.lead}
        </p>
        <p className="text-ink-muted mt-2 text-sm">{copy.signInHint}</p>
        <ComplaintForm
          locale={locale}
          applications={list.map((a) => ({
            id: a.id,
            label: `${a.reference} · ${a.school.name}`,
          }))}
        />
        <section aria-labelledby="mine-title" className="mt-12">
          <Heading level={2} size="h2" id="mine-title">
            {copy.mine.heading}
          </Heading>
          {mine.length === 0 ? (
            <p className="text-ink-muted mt-3 text-sm">{copy.mine.none}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {mine.map((c) => (
                <Card as="li" key={c.id} className="p-4 text-sm">
                  <p>
                    <span className="font-mono text-xs">
                      <bdi dir="ltr">{c.reference}</bdi>
                    </span>{" "}
                    · {copy.mine.status[c.status] ?? c.status} ·{" "}
                    <span className="text-ink-muted">
                      {date.format(c.createdAt)}
                    </span>
                  </p>
                  <p className="mt-1 break-words">
                    <bdi>{c.subject}</bdi>
                  </p>
                  <p className="text-ink-muted mt-2">
                    {c.resolutionNote ? (
                      <>
                        {copy.mine.note}: <bdi>{c.resolutionNote}</bdi>
                      </>
                    ) : c.status === "closed" ? null : (
                      copy.mine.waiting
                    )}
                  </p>
                </Card>
              ))}
            </ul>
          )}
        </section>
      </Container>
    </main>
  );
}
