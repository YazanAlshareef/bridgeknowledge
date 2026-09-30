import Link from "next/link";

import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import type { Locale } from "@/lib/locale";
import type { DestinationsResult } from "@/server/services/destinations.types";

import { GuidedFinder } from "./GuidedFinder";
import { FINDER_COPY } from "./finder-copy";
import { HOME_COPY } from "./home-copy";

/**
 * "Get your best-fit options in 30 seconds": the section around the guided
 * finder, which is the one client component on the page.
 *
 * The server prepares the finder's options from the live catalogue (labels
 * already in the reader's language) and hands them down as plain data. The
 * hero's "Help me choose" link points at `#finder`, which is this section. The
 * questions need script; without it the finder renders nothing and the
 * `<noscript>` paragraph points at the search above and the full list, so the
 * section never dead-ends.
 */
export function FinderSection({
  locale,
  catalogue,
}: {
  locale: Locale;
  catalogue: DestinationsResult;
}) {
  const copy = FINDER_COPY[locale];
  const isAr = locale === "ar";

  return (
    <section id="finder" aria-labelledby="finder-heading">
      <Container className="grid gap-8 py-16 sm:py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:py-24">
        <div className="min-w-0">
          <Heading
            level={2}
            size="h1"
            id="finder-heading"
            className="text-ink max-w-md"
          >
            {copy.title}
          </Heading>
          <p className="text-ink-muted mt-4 max-w-md text-base leading-relaxed">
            {copy.lead}
          </p>
        </div>

        <div className="min-w-0">
          <GuidedFinder
            locale={locale}
            courseTypes={catalogue.courseTypes.map((type) => ({
              value: type,
              label: courseTypeLabel(type, isAr),
            }))}
            countries={catalogue.countries.map((country) => ({
              value: country.code,
              label: isAr ? (country.nameAr ?? country.nameEn) : country.nameEn,
            }))}
            currencies={catalogue.currencies}
          />
          <noscript>
            <p className="text-ink-muted text-base">
              {copy.noScript}{" "}
              <Link
                href="/schools"
                className="text-accent underline underline-offset-4"
              >
                {HOME_COPY[locale].browseAll}
              </Link>
            </p>
          </noscript>
        </div>
      </Container>
    </section>
  );
}
