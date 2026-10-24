import type { Metadata } from "next";
import Link from "next/link";

import { SUPPORT_COPY } from "@/components/support/support-copy";
import { SupportForm } from "@/components/support/SupportForm";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import { pageMetadata } from "@/components/seo/page-metadata";
import { currentActor } from "@/lib/current-actor";
import { localizedHref } from "@/lib/locale-path";
import { currentLocale } from "@/lib/locale-server";
import { ApplicationService } from "@/server/services/application.service";
import { SupportCaseService } from "@/server/services/support-case.service";

export const dynamic = "force-dynamic";

const apps = new ApplicationService();
const cases = new SupportCaseService();

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  return pageMetadata({
    locale,
    path: "/support",
    title: SUPPORT_COPY[locale].metaTitle,
    description: SUPPORT_COPY[locale].metaDescription,
  });
}

/** Help and support (D-0038): ask a question, see the answer's source, hand it to staff. */
export default async function SupportPage() {
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  const copy = SUPPORT_COPY[locale];
  const signedIn = actor.kind === "user";
  const [list, mine] = signedIn
    ? await Promise.all([
        apps.listForActor(actor).catch(() => []),
        cases.listMine(actor).catch(() => []),
      ])
    : [[], []];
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
        <p className="mt-3 text-sm">
          <Link
            href={localizedHref("/complaints", locale)}
            className="underline underline-offset-4"
          >
            {copy.complaintLink}
          </Link>
        </p>
        <SupportForm
          locale={locale}
          applications={list.map((a) => ({
            id: a.id,
            label: `${a.reference} · ${a.school.name}`,
          }))}
        />
        {signedIn && (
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
                    {c.resolutionNote && (
                      <p className="text-ink-muted mt-2">
                        {copy.mine.note}: <bdi>{c.resolutionNote}</bdi>
                      </p>
                    )}
                  </Card>
                ))}
              </ul>
            )}
          </section>
        )}
      </Container>
    </main>
  );
}
