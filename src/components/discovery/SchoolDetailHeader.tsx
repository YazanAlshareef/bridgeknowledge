import { Breadcrumbs, type BreadcrumbItem } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { FactList, type Fact } from "@/components/ui/fact-list";
import { Heading } from "@/components/ui/heading";
import { PriceTag } from "@/components/ui/price-tag";
import { TextLink } from "@/components/ui/text-link";
import { direction, type Locale } from "@/lib/locale";
import type { SchoolDetailResult } from "@/server/services/school-search.types";

import { accreditationList } from "./accreditation-list";
import { MetaLine } from "./meta-line";
import { priceTagUnit } from "./price-list";
import { SaveSchoolButton } from "./SaveSchoolButton";
import { SchoolTransitionTarget } from "./SchoolTransitionTarget";
import { localisedName, schoolFacts } from "./school-facts";
import { SCHOOL_COPY } from "./school-copy";
import { safeWebsiteUrl } from "./school-sections";
import { DISCOVERY_COPY } from "./search-copy";

/** What the header needs to draw the save button; omit it to draw none. */
export interface SchoolDetailSave {
  signedIn: boolean;
  saved: boolean;
  /** The shortlist rows for this school (needed to remove it). */
  itemIds: readonly string[];
  /** The page to come back to after signing in. */
  returnTo: string;
}

export interface SchoolDetailHeaderProps {
  school: SchoolDetailResult;
  locale?: Locale;
  save?: SchoolDetailSave;
}

/**
 * The top of a school's page: an ink band with the breadcrumb, the name, where
 * it is, the accreditations it reports, the save button, and under a hairline
 * the facts a family compares first (what it costs and how it teaches).
 *
 * Every figure is derived by the service from the school's PUBLISHED courses
 * (the same fields a card on /schools shows, worded by the same helper), and
 * the price lines are the school's own: one per currency and unit, never
 * converted, never merged into one "cheapest". Accreditations are the school's
 * own claims and are worded that way, as text, never a badge or a tick.
 */
export function SchoolDetailHeader({
  school,
  locale = "en",
  save,
}: SchoolDetailHeaderProps) {
  const copy = SCHOOL_COPY[locale];
  const card = DISCOVERY_COPY[locale].card;
  const website = safeWebsiteUrl(school.websiteUrl);
  const cityName = localisedName(
    locale,
    school.city.nameEn,
    school.city.nameAr,
  );
  const countryName = localisedName(
    locale,
    school.country.nameEn,
    school.country.nameAr,
  );

  const trail: BreadcrumbItem[] = [
    { label: copy.breadcrumbRoot, href: "/schools" },
    ...(countryName
      ? [
          {
            label: countryName,
            href: `/schools?country=${encodeURIComponent(school.country.code)}`,
          },
        ]
      : []),
    ...(cityName
      ? [
          {
            label: cityName,
            href: `/schools?country=${encodeURIComponent(school.country.code)}&city=${encodeURIComponent(school.city.slug)}`,
          },
        ]
      : []),
    { label: school.name },
  ];

  const facts: Fact[] = [
    ...(school.prices.length > 0
      ? [
          {
            label: card.from,
            wide: true,
            value: (
              <>
                {school.prices.map((price) => (
                  <span
                    key={`${price.currency}-${price.unit}`}
                    className="block"
                  >
                    <PriceTag
                      amountMinor={price.lowestPriceMinor}
                      currency={price.currency}
                      locale={locale}
                      unit={priceTagUnit(price.unit)}
                      tone="band"
                    />
                  </span>
                ))}
              </>
            ),
          },
        ]
      : []),
    ...schoolFacts(school, card),
  ];

  return (
    <header
      data-vt-header
      dir={direction(locale)}
      lang={locale}
      className="bg-band bg-grad-hero text-band-ink"
    >
      <SchoolTransitionTarget schoolId={school.id} />
      <Container className="py-6 sm:py-8">
        <Breadcrumbs items={trail} locale={locale} tone="band" />

        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <MetaLine
              tone="band"
              items={[
                cityName && (
                  <span className="text-band-ink font-medium">{cityName}</span>
                ),
                countryName,
                school.yearFounded && card.established(school.yearFounded),
              ]}
            />
            <Heading level={1} size="h1" className="mt-2 max-w-3xl">
              <bdi>{school.name}</bdi>
            </Heading>
            {school.accreditations.length > 0 && (
              // The school's own claims, as plain text: never a badge or a
              // tick, which would say the platform checked them.
              <p className="text-band-muted mt-3 max-w-3xl text-sm">
                {card.reported}{" "}
                <span className="text-band-ink">
                  {accreditationList(school.accreditations, locale)}
                </span>
              </p>
            )}
            {website && (
              // Only ever an address `safeWebsiteUrl` allows; none, no link.
              <p className="mt-3 text-sm">
                <TextLink
                  href={website}
                  external
                  tone="band"
                  locale={locale}
                  className="pointer-coarse:min-h-11"
                >
                  {copy.ownWebsite}
                </TextLink>
              </p>
            )}
          </div>

          {save && (
            <div className="shrink-0">
              <SaveSchoolButton
                schoolId={school.id}
                schoolName={school.name}
                signedIn={save.signedIn}
                initiallySaved={save.saved}
                shortlistItemIds={save.itemIds}
                returnTo={save.returnTo}
                locale={locale}
                onBand
              />
            </div>
          )}
        </div>

        {facts.length > 0 && (
          <div className="border-band-line mt-6 border-t pt-6">
            <FactList
              items={facts}
              tone="band"
              columns={facts.length >= 5 ? 5 : facts.length === 4 ? 4 : 3}
            />
          </div>
        )}
      </Container>
    </header>
  );
}
