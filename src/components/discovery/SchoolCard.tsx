import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CARD_TEXT_CLASS } from "@/components/ui/card";
import { CityCard } from "@/components/ui/city-card";
import { FactList } from "@/components/ui/fact-list";
import { Icon } from "@/components/ui/icon";
import { PriceLine } from "@/components/school/PriceLine";
import { PriceTag } from "@/components/ui/price-tag";
import { cn } from "@/lib/cn";
import { direction, type Locale } from "@/lib/locale";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { accreditationList } from "./accreditation-list";
import { courseTypeLabel } from "./catalog-labels";
import { MetaLine } from "./meta-line";
import { SaveSchoolButton } from "./SaveSchoolButton";
import { SchoolProse } from "./SchoolProse";
import { SchoolLink } from "./SchoolLink";
import { localisedName, schoolFacts } from "./school-facts";
import { safeAssetUrl } from "./school-sections";
import { DISCOVERY_COPY } from "./search-copy";

/** How many course-type badges a card shows before it says "+n more". */
const MAX_TYPE_BADGES = 3;

/** What the card needs to draw the save heart; omit it to draw none. */
export interface SchoolCardSave {
  signedIn: boolean;
  saved: boolean;
  /** The shortlist rows for this school (needed to remove it). */
  itemIds: readonly string[];
  /** The page to come back to after signing in. */
  returnTo: string;
}

export interface SchoolCardProps {
  school: SchoolSearchResult;
  locale?: Locale;
  save?: SchoolCardSave;
  className?: string;
  /**
   * The first card of a page: its photograph is the likely largest paint, so it
   * loads at once and at high priority. Every other card's is lazy.
   */
  priority?: boolean;
}

/**
 * One school in the results.
 *
 * Presentational and server-rendered: it fetches nothing and owns no state
 * (the save heart is the one client island, and is optional). The whole card
 * is one link, the school's name, stretched over the card with a pseudo
 * element; the save button sits above it, and so do the words a person may
 * want to copy (city, summary, facts, accreditations, price: `CARD_TEXT_CLASS`).
 * Every fact on it is something the search service computed from published
 * courses, and nothing is converted, summed or ranked across currencies: a
 * school that prices in two currencies shows two lines.
 *
 * Accreditations are the school's own claims and are worded that way.
 */
export function SchoolCard({
  school,
  locale = "en",
  save,
  className,
  priority = false,
}: SchoolCardProps) {
  const isAr = locale === "ar";
  const copy = DISCOVERY_COPY[locale].card;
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
  const href = `/schools/${school.slug}`;

  const facts = schoolFacts(school, copy);

  const shownTypes = school.courseTypes.slice(0, MAX_TYPE_BADGES);
  const hiddenTypes = school.courseTypes.length - shownTypes.length;

  // A cover is drawn as <img src>: only an address safe to link is loaded.
  const coverUrl = safeAssetUrl(school.coverImageUrl);

  let media: ReactNode;
  if (coverUrl) {
    media =
      (
        /*
         * A plain <img>, not next/image: school photographs are third-party
         * URLs on hosts not known ahead of time. It is `absolute inset-0`
         * inside an aspect-ratio box, which is load-bearing: an in-flow image
         * contributes its intrinsic size (a 1200px photo) to every flex and
         * grid ancestor's automatic minimum width and forced a horizontal
         * scrollbar on phones. Out of flow, it contributes nothing.
         */
        <div
          data-vt-media
          className="bg-surface-sunken rounded-card relative aspect-[21/9] overflow-hidden md:aspect-[4/3]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverUrl}
            alt={school.coverImageAlt ?? ""}
            // The box above has the aspect ratio, so nothing shifts when the
            // photograph arrives; the attributes are the ratio for engines that
            // read them before the CSS.
            width={800}
            height={600}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            decoding="async"
            className="bk-zoom absolute inset-0 h-full w-full object-cover"
          />
        </div>
      );
  } else {
    // Until real photographs exist (D-0030): a labelled drawing of the city.
    // One element: a strip above the details on a phone, a tile beside them from `md`.
    const names = {
      cityName: cityName ?? school.name,
      countryName: countryName ?? "",
      locale,
      seed: school.city.slug,
    };
    media = (
      <div data-vt-media className="rounded-card">
        <CityCard variant="card" {...names} />
      </div>
    );
  }

  return (
    <Card
      as="article"
      interactive
      data-vt-card
      dir={direction(locale)}
      lang={locale}
      className={cn(
        "bk-cue-host bk-lift flex min-w-0 flex-col md:flex-row",
        className,
      )}
    >
      <div className="p-3 md:w-64 md:shrink-0 md:p-4 md:pe-0">{media}</div>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 md:p-5">
        <div className="pe-12">
          <MetaLine
            className={CARD_TEXT_CLASS}
            items={[
              cityName && (
                <span className="text-ink font-medium">{cityName}</span>
              ),
              countryName,
              school.yearFounded && copy.established(school.yearFounded),
            ]}
          />
          <h3
            data-vt-name
            className="text-h3 mt-1 w-fit max-w-full font-semibold text-balance rtl:tracking-normal"
          >
            <SchoolLink
              schoolId={school.id}
              href={href}
              prefetch={false}
              className="hover:text-accent after:rounded-card after:absolute after:inset-0"
            >
              <bdi>{school.name}</bdi>
            </SchoolLink>
          </h3>

          {school.courseTypes.length > 0 && (
            <ul
              aria-label={copy.courseTypes}
              className="mt-3 flex flex-wrap gap-2"
            >
              {shownTypes.map((type) => (
                <li key={type}>
                  <Badge>{courseTypeLabel(type, isAr)}</Badge>
                </li>
              ))}
              {hiddenTypes > 0 && (
                <li>
                  <Badge>{copy.moreTypes(hiddenTypes)}</Badge>
                </li>
              )}
            </ul>
          )}
        </div>

        {/* Listings are written by the school, usually in English. Until an
            Arabic summary exists the English one is drawn in its own LTR
            element and marked (SchoolProse), so its full stop and the
            clamp's ellipsis stay at the end of the line. */}
        <SchoolProse
          en={school.summary}
          ar={school.summaryAr}
          locale={locale}
          className={cn(
            "text-ink-muted line-clamp-2 text-sm leading-relaxed",
            CARD_TEXT_CLASS,
          )}
        />

        <FactList
          items={facts}
          selectable
          // Values sit on one line across the row even when a label wraps.
          className="[&_dd]:text-base [&_dd]:font-medium [&>div]:flex [&>div]:flex-col [&>div]:justify-between"
        />

        <div className="border-line mt-auto flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t pt-4">
          <div className="min-w-0 flex-1 basis-56">
            {school.accreditations.length > 0 && (
              // The school's own claims, as plain text: never a badge or a
              // tick, which would say the platform checked them.
              <p className={cn("text-ink-muted text-sm", CARD_TEXT_CLASS)}>
                {copy.reported}{" "}
                <span className="text-ink">
                  {accreditationList(school.accreditations, locale)}
                </span>
              </p>
            )}
            {/* Shown on pointer hover and keyboard focus only (globals.css);
                the name above is the link, so this adds nothing a touch
                screen or a screen reader needs. */}
            <p
              aria-hidden="true"
              className="bk-cue text-accent mt-2 items-center gap-1.5 text-sm font-medium"
            >
              {copy.view}
              <Icon name="arrow-right" size={16} />
            </p>
          </div>

          <div className={cn("text-start", CARD_TEXT_CLASS)}>
            <p className="text-ink-muted text-sm">{copy.from}</p>
            {school.prices.length === 0 ? (
              <PriceTag amountMinor={null} currency={null} locale={locale} />
            ) : (
              school.prices.map((price) => (
                <p key={`${price.currency}-${price.unit}`}>
                  <PriceLine
                    amountMinor={price.lowestPriceMinor}
                    currency={price.currency}
                    unit={price.unit}
                    basis={price.basis}
                    tierRange={price.tierRange}
                    showFrom={false}
                    locale={locale}
                    className="text-lg"
                  />
                </p>
              ))
            )}
          </div>
        </div>
      </div>

      {save && (
        <div className="absolute end-3 top-3 z-10">
          <SaveSchoolButton
            schoolId={school.id}
            schoolName={school.name}
            signedIn={save.signedIn}
            initiallySaved={save.saved}
            shortlistItemIds={save.itemIds}
            returnTo={save.returnTo}
            locale={locale}
            variant="icon"
          />
        </div>
      )}
    </Card>
  );
}
