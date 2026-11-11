import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/heading";
import { PriceTag } from "@/components/ui/price-tag";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { TextLink } from "@/components/ui/text-link";
import { direction, intlLocale, type Locale } from "@/lib/locale";
import type { SchoolDetailResult } from "@/server/services/school-search.types";

import { courseTypeLabel } from "./catalog-labels";
import { priceTagUnit } from "./price-list";
import { SCHOOL_COPY } from "./school-copy";
import { barPrice, safeWebsiteUrl } from "./school-sections";
import { DISCOVERY_COPY } from "./search-copy";
import { SchoolProse } from "./SchoolProse";

/**
 * What the school offers, in the school's own terms: how many courses and
 * accommodation options, which course types, and how prices work. Every figure
 * is a count or a list of what the catalogue holds; nothing is claimed about
 * popularity, quality or outcomes.
 */
export function OverviewContent({
  school,
  locale,
}: {
  school: Pick<
    SchoolDetailResult,
    "courses" | "accommodations" | "courseTypes"
  >;
  locale: Locale;
}) {
  const copy = SCHOOL_COPY[locale].overview;

  if (school.courses.length === 0) {
    return (
      <p className="bg-surface-sunken text-ink-muted rounded-card p-6 text-sm">
        {copy.noCourses}
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-ink text-lg">
        {(() => {
          const parts = copy.offerParts(
            school.courses.length,
            school.accommodations.length,
          );
          // Each number+noun pair is its own isolate and the conjunction sits
          // outside, set off by spaces, so no digit can pull a "و" after it.
          return (
            <>
              <bdi>{parts.courses}</bdi>
              {parts.accommodations && (
                <>
                  {" "}
                  {parts.and} <bdi>{parts.accommodations}</bdi>
                </>
              )}
            </>
          );
        })()}
      </p>
      {school.courseTypes.length > 0 && (
        <div>
          <Eyebrow>{copy.courseTypes}</Eyebrow>
          <ul
            aria-label={copy.courseTypes}
            className="mt-2 flex flex-wrap gap-2"
          >
            {school.courseTypes.map((type) => (
              <li key={type}>
                <Badge>{courseTypeLabel(type, locale === "ar")}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-ink-muted max-w-prose text-sm">{copy.priceNote}</p>
    </div>
  );
}

/**
 * What the school wrote about itself: its one-line summary, its description,
 * its website. All of it is the school's own text and is isolated (`<bdi>`),
 * since it is usually English on an Arabic page.
 */
export function AboutContent({
  school,
  locale,
}: {
  school: Pick<SchoolDetailResult, "summary" | "description" | "websiteUrl"> &
    Partial<Pick<SchoolDetailResult, "summaryAr" | "descriptionAr">>;
  locale: Locale;
}) {
  const copy = SCHOOL_COPY[locale].about;
  const website = safeWebsiteUrl(school.websiteUrl);

  return (
    <div className="max-w-prose space-y-4">
      <SchoolProse
        en={school.summary}
        ar={school.summaryAr}
        locale={locale}
        className="text-ink text-lg leading-relaxed"
      />
      <SchoolProse
        en={school.description}
        ar={school.descriptionAr}
        locale={locale}
        className="text-ink-muted leading-relaxed whitespace-pre-line"
      />
      {website && (
        <p>
          <TextLink href={website} external locale={locale}>
            {copy.website}
          </TextLink>
        </p>
      )}
    </div>
  );
}

/**
 * The phone's bottom bar: what it costs, and the one action. One row only (the
 * bar reserves exactly that much room), so a school with several price lines
 * names its currencies here and leaves the lines to the page rather than
 * choosing one as the headline.
 */
export function SchoolActionBar({
  prices,
  locale,
}: {
  prices: SchoolDetailResult["prices"];
  locale: Locale;
}) {
  const copy = SCHOOL_COPY[locale].bar;
  const price = barPrice(prices);
  const list = (currencies: readonly string[]) =>
    new Intl.ListFormat(intlLocale(locale), {
      style: "narrow",
      type: "conjunction",
    }).format(currencies);

  return (
    <StickyActionBar hideFrom="lg">
      <div
        dir={direction(locale)}
        lang={locale}
        className="flex w-full items-center justify-between gap-3"
      >
        <div className="min-w-0 text-start">
          {price.kind === "single" && (
            <>
              <p className="text-ink-muted text-xs">
                {DISCOVERY_COPY[locale].card.from}
              </p>
              <p className="text-base">
                <PriceTag
                  amountMinor={price.entry.lowestPriceMinor}
                  currency={price.entry.currency}
                  locale={locale}
                  unit={priceTagUnit(price.entry.unit)}
                />
              </p>
            </>
          )}
          {price.kind === "several" && (
            <p className="text-ink text-sm font-medium">
              {copy.pricesIn} <bdi>{list(price.currencies)}</bdi>
            </p>
          )}
        </div>
        <a href="#courses" className={buttonClassName("primary", "shrink-0")}>
          {copy.choose}
        </a>
      </div>
    </StickyActionBar>
  );
}
