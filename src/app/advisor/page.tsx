import type { Metadata } from "next";

import { ADVISOR_COPY } from "@/components/advisor/advisor-copy";
import { AdvisorForm } from "@/components/advisor/AdvisorForm";
import { Container } from "@/components/ui/container";
import { ErrorState } from "@/components/ui/error-state";
import { pageMetadata } from "@/components/seo/page-metadata";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { anonymousActor } from "@/server/auth/context";
import { DestinationsService } from "@/server/services/destinations.service";

export const dynamic = "force-dynamic";

const destinations = new DestinationsService();

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  return pageMetadata({
    locale,
    path: "/advisor",
    title: ADVISOR_COPY[locale].metaTitle,
    description: ADVISOR_COPY[locale].metaDescription,
  });
}

/**
 * The Sales Advisor (D-0037). Public, like the catalogue it reads. It
 * shortlists; it does not apply, book, message anyone or promise a place.
 */
export default async function AdvisorPage() {
  const [locale, actor] = await Promise.all([currentLocale(), currentActor()]);
  const copy = ADVISOR_COPY[locale];
  let options;
  try {
    options = await destinations.list(anonymousActor);
  } catch {
    options = null;
  }

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-4xl py-8 sm:py-12">
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>
        {options ? (
          <AdvisorForm
            countries={options.countries}
            currencies={options.currencies}
            courseTypes={options.courseTypes}
            locale={locale}
            signedIn={actor.kind === "user"}
          />
        ) : (
          <ErrorState className="mt-8" locale={locale} />
        )}
      </Container>
    </main>
  );
}
