import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import { direction, type Locale } from "@/lib/locale";
import type { AccommodationSummary } from "@/server/services/school-search.types";

import { accommodationTypeLabel, priceUnitLabel } from "./catalog-labels";

export interface AccommodationListProps {
  accommodations: AccommodationSummary[];
  locale?: Locale;
  onSelectAccommodation?: (id: string) => void;
  selectedAccommodationId?: string;
}

/** The accommodation options a school offers, with gender restrictions stated plainly. */
export function AccommodationList({
  accommodations,
  locale = "en",
  onSelectAccommodation,
  selectedAccommodationId,
}: AccommodationListProps) {
  const isAr = locale === "ar";

  if (accommodations.length === 0) {
    return (
      <div
        dir={direction(locale)}
        lang={locale}
        className="border-border-subtle bg-surface-muted rounded-token-lg text-ink-muted p-6 text-center text-sm"
      >
        {isAr
          ? "ما فيه خيارات سكن مسجّلة لهذا المعهد حاليًا."
          : "No accommodation options currently listed."}
      </div>
    );
  }

  return (
    <div dir={direction(locale)} lang={locale} className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-ink text-base font-semibold">
          {isAr ? "خيارات السكن" : "Accommodation options"}
        </h3>
        <span className="text-ink-muted text-sm tabular-nums">
          {accommodations.length}
        </span>
      </div>

      <ul className="grid grid-cols-1 gap-4">
        {accommodations.map((accommodation) => {
          const isSelected = selectedAccommodationId === accommodation.id;

          return (
            <li key={accommodation.id}>
              <article
                className={cn(
                  "rounded-token-lg border p-5 transition-colors",
                  isSelected
                    ? "border-primary bg-primary-subtle"
                    : "border-border-subtle bg-surface-raised",
                )}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="flex-1">
                    <div className="text-ink-muted flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="font-medium">
                        {accommodationTypeLabel(
                          accommodation.accommodationType,
                          isAr,
                        )}
                      </span>
                      {(accommodation.isFemaleOnly ||
                        accommodation.isMaleOnly) && (
                        <>
                          <span aria-hidden="true" className="opacity-50">
                            ·
                          </span>
                          <span className="text-ink font-medium">
                            {accommodation.isFemaleOnly
                              ? isAr
                                ? "للطالبات فقط"
                                : "Female students only"
                              : isAr
                                ? "للطلاب فقط"
                                : "Male students only"}
                          </span>
                        </>
                      )}
                    </div>

                    <h4 className="text-ink mt-1 text-base font-semibold">
                      {accommodation.name}
                    </h4>

                    {accommodation.description && (
                      <p className="text-ink-muted mt-2 text-sm leading-relaxed">
                        <bdi>{accommodation.description}</bdi>
                      </p>
                    )}
                  </div>

                  <div className="border-border-subtle flex flex-row items-center justify-between border-t pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                    <div className="text-start sm:text-end">
                      <span className="text-ink-muted block text-sm">
                        {isAr ? "السعر" : "Rate"}
                      </span>
                      <p className="text-ink text-base font-bold tabular-nums">
                        {formatMoney(
                          accommodation.priceAmountMinor,
                          accommodation.priceCurrency,
                          locale,
                        )}
                      </p>
                      <span className="text-ink-muted block text-sm">
                        {priceUnitLabel(accommodation.priceUnit, isAr)}
                      </span>
                    </div>

                    {onSelectAccommodation && (
                      <button
                        type="button"
                        onClick={() => onSelectAccommodation(accommodation.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          "rounded-token mt-3 px-4 py-2 text-sm font-medium transition-colors",
                          isSelected
                            ? "bg-primary text-ink-inverted"
                            : "border-border-subtle bg-surface-raised text-ink hover:bg-surface-muted border",
                        )}
                      >
                        {isSelected
                          ? isAr
                            ? "مختارة"
                            : "Selected"
                          : isAr
                            ? "اختيار هذا السكن"
                            : "Select accommodation"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
