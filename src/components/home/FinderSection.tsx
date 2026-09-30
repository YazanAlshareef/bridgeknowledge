import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import type { Locale } from "@/lib/locale";
import type { DestinationsResult } from "@/server/services/destinations.types";

import { GuidedFinder } from "./GuidedFinder";
import { FINDER_COPY } from "./finder-copy";
import { finderStepKeys } from "./finder-url";

/**
 * The section around the guided finder ("Narrow the list in four questions"), which is the one client component on the page.
 *
 * The server prepares the finder's options from the live catalogue (labels
 * already in the reader's language) and hands them down as plain data. The
 * hero's "Help me choose" link points at `#finder`, which is this section. The
 * first question is real markup in a real GET form, so the section is the same
 * height with or without script and never dead-ends (see `GuidedFinder`).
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
  const questions = finderStepKeys({
    courseTypes: catalogue.courseTypes.length,
    countries: catalogue.countries.length,
    currencies: catalogue.currencies.length,
  }).length;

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
            {copy.title(questions)}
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
              currencies: country.currencies,
            }))}
            currencies={catalogue.currencies}
          />
        </div>
      </Container>
    </section>
  );
}
