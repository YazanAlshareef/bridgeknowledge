import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PrivacyRequestButton } from "@/components/privacy/PrivacyRequests";
import { PRIVACY_COPY } from "@/components/privacy/privacy-copy";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import { TextLink } from "@/components/ui/text-link";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { DataRequestsService } from "@/server/services/data-requests.service";
import { NO_INDEX } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: PRIVACY_COPY[await currentLocale()].metaTitle,
    // A signed-in page: nothing for a search engine to index.
    robots: NO_INDEX,
  };
}

const requests = new DataRequestsService();

export default async function PrivacyRequestsPage() {
  const actor = await currentActor();
  if (actor.kind !== "user") redirect("/login?next=/account/privacy");

  const [locale, mine] = await Promise.all([
    currentLocale(),
    requests.listMine(actor),
  ]);
  const copy = PRIVACY_COPY[locale];
  const date = (value: Date) =>
    new Intl.DateTimeFormat(
      locale === "ar" ? "ar-u-nu-latn-ca-gregory" : "en-GB",
      { dateStyle: "long", timeZone: "UTC" },
    ).format(value);
  const hasOpen = (type: "export" | "deletion") =>
    mine.some((r) => r.type === type && r.status === "open");

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-3xl py-10 sm:py-14">
        <Heading level={1}>{copy.title}</Heading>
        <p className="text-ink-muted mt-3 text-base leading-relaxed">
          {copy.lead}
        </p>
        <p className="mt-3 text-sm">
          <TextLink href="/privacy">{copy.readNotice}</TextLink>
        </p>

        <div className="mt-8 space-y-0">
          {(["export", "deletion"] as const).map((type) => (
            <section
              key={type}
              aria-labelledby={`pr-${type}`}
              className="border-line border-t py-6"
            >
              <Heading level={2} size="h3" id={`pr-${type}`}>
                {type === "export" ? copy.exportTitle : copy.deletionTitle}
              </Heading>
              <p className="text-ink-muted mt-2 max-w-xl text-base leading-relaxed">
                {type === "export" ? copy.exportBody : copy.deletionBody}
              </p>
              <div className="mt-4">
                <PrivacyRequestButton
                  type={type}
                  locale={locale}
                  disabled={hasOpen(type)}
                />
                {hasOpen(type) && (
                  <p className="text-ink-muted mt-2 text-sm">
                    {copy.alreadyOpen}
                  </p>
                )}
              </div>
            </section>
          ))}
        </div>

        <section
          aria-labelledby="pr-list"
          className="border-line border-t py-6"
        >
          <Heading level={2} size="h3" id="pr-list">
            {copy.yourRequests}
          </Heading>
          {mine.length === 0 ? (
            <p className="text-ink-muted mt-2 text-base">{copy.none}</p>
          ) : (
            <ul className="mt-3">
              {mine.map((request) => (
                <li
                  key={request.id}
                  className="border-line border-t py-4 first:border-t-0"
                >
                  <p className="text-ink font-medium">
                    {copy.type[request.type]}
                    <span className="text-ink-muted font-normal">
                      <span aria-hidden="true">{" · "}</span>
                      {copy.status[request.status]}
                    </span>
                  </p>
                  <p className="text-ink-muted mt-1 text-sm tabular-nums">
                    {copy.sent(date(request.createdAt))}
                    {request.resolvedAt && (
                      <>
                        <span aria-hidden="true">{" · "}</span>
                        {copy.answered(date(request.resolvedAt))}
                      </>
                    )}
                  </p>
                  {request.resolutionNote && (
                    <p className="text-ink mt-2 max-w-xl text-base leading-relaxed">
                      <span className="font-medium">{copy.ourAnswer}: </span>
                      <bdi>{request.resolutionNote}</bdi>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </Container>
    </main>
  );
}
