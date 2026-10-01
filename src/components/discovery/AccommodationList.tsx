import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Heading } from "@/components/ui/heading";
import { PriceTag } from "@/components/ui/price-tag";
import { cn } from "@/lib/cn";
import { direction, type Locale } from "@/lib/locale";
import type { AccommodationSummary } from "@/server/services/school-search.types";

import { ApplySelectButton } from "./apply-selection";
import { accommodationTypeLabel } from "./catalog-labels";
import { priceTagUnit } from "./price-list";
import { SCHOOL_COPY } from "./school-copy";

export interface AccommodationListProps {
  accommodations: AccommodationSummary[];
  locale?: Locale;
  /** Offer "Select" on each card. Needs an `ApplySelectionProvider`. */
  selectable?: boolean;
}

/**
 * One accommodation option: its type, name, price per night or per week, and
 * a plain badge when it is for women or men only.
 *
 * What the school charges for accommodation is not part of the course quote
 * this platform captures. The section says so once, above the list; each
 * card shows the school's own rate and unit and nothing else.
 */
export function AccommodationCard({
  accommodation,
  locale = "en",
  selectable = false,
}: {
  accommodation: AccommodationSummary;
  locale?: Locale;
  selectable?: boolean;
}) {
  const isAr = locale === "ar";
  const copy = SCHOOL_COPY[locale].accommodation;

  return (
    <Card
      as="article"
      dir={direction(locale)}
      lang={locale}
      className={cn(
        "flex min-w-0 flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between",
        "has-[button[aria-pressed=true]]:border-accent",
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>
            {accommodationTypeLabel(accommodation.accommodationType, isAr)}
          </Badge>
          {accommodation.isFemaleOnly && <Badge>{copy.femaleOnly}</Badge>}
          {accommodation.isMaleOnly && <Badge>{copy.maleOnly}</Badge>}
        </div>
        <Heading level={3} size="h3" className="mt-2 font-semibold">
          <bdi>{accommodation.name}</bdi>
        </Heading>
        {accommodation.description && (
          <p className="text-ink-muted mt-2 text-sm leading-relaxed">
            <bdi>{accommodation.description}</bdi>
          </p>
        )}
      </div>

      <div className="border-line flex flex-row flex-wrap items-center justify-between gap-3 border-t pt-4 sm:shrink-0 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
        <p>
          <PriceTag
            amountMinor={accommodation.priceAmountMinor}
            currency={accommodation.priceCurrency}
            locale={locale}
            unit={priceTagUnit(accommodation.priceUnit)}
            className="text-xl"
          />
        </p>
        {selectable && (
          <ApplySelectButton
            kind="accommodation"
            id={accommodation.id}
            label={copy.select}
            selectedLabel={copy.selected}
            ariaLabel={copy.selectNamed(accommodation.name)}
          />
        )}
      </div>
    </Card>
  );
}

/**
 * The accommodation a school offers. The section (and its heading and the
 * "paid to the school" note) belongs to the page; this is the list.
 */
export function AccommodationList({
  accommodations,
  locale = "en",
  selectable = false,
}: AccommodationListProps) {
  return (
    <ul
      dir={direction(locale)}
      lang={locale}
      className="grid grid-cols-1 gap-4"
    >
      {accommodations.map((accommodation) => (
        <li key={accommodation.id} className="min-w-0">
          <AccommodationCard
            accommodation={accommodation}
            locale={locale}
            selectable={selectable}
          />
        </li>
      ))}
    </ul>
  );
}
