"use client";

import { direction, type Locale } from "@/lib/locale";
import type { CountryOption } from "@/server/services/destinations.types";

import { courseTypeLabel } from "./catalog-labels";

/**
 * The filter state, named to MIRROR THE SEARCH API exactly.
 *
 * These field names are `GET /api/v1/schools` query parameters, not UI
 * vocabulary, and that is deliberate. The previous version emitted
 * `searchQuery`, `cityId` and `sortBy` while the API takes `name`, `city` (a
 * slug, not a UUID) and `sort` — under a `.strict()` schema, wiring it up
 * returned 422 on every request. Mirroring the contract means the page hands
 * this object almost straight to the query string with nothing to translate,
 * and a rename on either side stops compiling.
 *
 * Every field is a string, including the empty string for "not set", because
 * these round-trip through a URL.
 */
export interface FilterValues {
  /** Matches school name. NOT location — the dropdowns own that. */
  name: string;
  /** ISO 3166-1 alpha-2, lowercase. */
  country: string;
  /** City SLUG. */
  city: string;
  /** One of `COURSE_TYPES`, or "" for any. */
  courseType: string;
  /** ISO 4217. Required by the API for a price sort. */
  currency: string;
  sort: "name" | "price_asc" | "price_desc";
}

export const EMPTY_FILTERS: FilterValues = {
  name: "",
  country: "",
  city: "",
  courseType: "",
  currency: "",
  sort: "name",
};

export interface SchoolFilterBarProps {
  values: FilterValues;
  /** Countries with their cities, from `GET /api/v1/destinations`. */
  destinations: CountryOption[];
  /** Currencies the catalogue actually bills in. */
  currencies: string[];
  /** Course types some listable school teaches, from destinations. */
  courseTypes: readonly string[];
  locale?: Locale;
  onChange: (newValues: FilterValues) => void;
  onReset: () => void;
}

const FIELD_CLASSES =
  "border-border-subtle bg-surface text-ink placeholder-ink-muted focus:border-primary rounded-token w-full border px-3 py-2 text-sm focus:outline-none";

const LABEL_CLASSES = "text-ink mb-1 block text-sm font-medium";

function localisedName(
  locale: Locale,
  nameEn: string,
  nameAr: string | null,
): string {
  return locale === "ar" ? (nameAr ?? nameEn) : nameEn;
}

/**
 * Client-side filter controls: school name, destination, billing currency and
 * sort order. Fully controlled — it holds no state of its own, so the caller
 * owns the query string and a filtered search stays linkable.
 */
export function SchoolFilterBar({
  values,
  destinations,
  currencies,
  courseTypes,
  locale = "en",
  onChange,
  onReset,
}: SchoolFilterBarProps) {
  const isAr = locale === "ar";

  const selectedCountry = destinations.find((c) => c.code === values.country);
  const citiesInScope = selectedCountry
    ? selectedCountry.cities
    : destinations.flatMap((c) => c.cities);

  /**
   * A price sort is rejected by the API without a currency, so choosing one
   * fills the currency in rather than letting the request fail.
   *
   * This is not a convenience. Amounts in different currencies cannot be
   * ordered against each other — there is no exchange rate in this system —
   * so "cheapest first" has no meaning until a currency is named. Picking the
   * first available one and SHOWING it in the control beats both a silent
   * guess and an error the visitor cannot act on.
   */
  function handleSortChange(sort: FilterValues["sort"]) {
    const needsCurrency = sort !== "name" && !values.currency;
    onChange({
      ...values,
      sort,
      currency: needsCurrency ? (currencies[0] ?? "") : values.currency,
    });
  }

  function handleCurrencyChange(currency: string) {
    // Clearing the currency while sorting by price would make the next
    // request invalid, so the sort falls back with it.
    const sort = !currency && values.sort !== "name" ? "name" : values.sort;
    onChange({ ...values, currency, sort });
  }

  const sortingByPrice = values.sort !== "name";

  return (
    <div
      dir={direction(locale)}
      lang={locale}
      className="border-border-subtle bg-surface-raised rounded-token-lg w-full border p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <label htmlFor="discovery-search" className={LABEL_CLASSES}>
            {/*
              Says "name", because the API matches the school's name and
              nothing else. The old label promised "name or location" and the
              filter quietly did not deliver it.
            */}
            {isAr ? "ابحث باسم المعهد" : "Search by school name"}
          </label>
          <input
            id="discovery-search"
            type="search"
            value={values.name}
            onChange={(event) =>
              onChange({ ...values, name: event.target.value })
            }
            placeholder={isAr ? "مثال: كابلان" : "e.g. Kaplan"}
            className={FIELD_CLASSES}
          />
        </div>

        <div>
          <label htmlFor="discovery-country" className={LABEL_CLASSES}>
            {isAr ? "الدولة" : "Country"}
          </label>
          <select
            id="discovery-country"
            value={values.country}
            onChange={(event) =>
              // Changing country invalidates a previously chosen city.
              onChange({ ...values, country: event.target.value, city: "" })
            }
            className={FIELD_CLASSES}
          >
            <option value="">
              {isAr ? "جميع الوجهات" : "All destinations"}
            </option>
            {destinations.map((country) => (
              <option key={country.code} value={country.code}>
                {localisedName(locale, country.nameEn, country.nameAr)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="discovery-city" className={LABEL_CLASSES}>
            {isAr ? "المدينة" : "City"}
          </label>
          <select
            id="discovery-city"
            value={values.city}
            onChange={(event) =>
              onChange({ ...values, city: event.target.value })
            }
            disabled={citiesInScope.length === 0}
            className={`${FIELD_CLASSES} disabled:opacity-50`}
          >
            <option value="">{isAr ? "جميع المدن" : "All cities"}</option>
            {citiesInScope.map((city) => (
              <option key={city.id} value={city.slug}>
                {localisedName(locale, city.nameEn, city.nameAr)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="discovery-course-type" className={LABEL_CLASSES}>
            {isAr ? "نوع الدورة" : "Course type"}
          </label>
          <select
            id="discovery-course-type"
            value={values.courseType}
            onChange={(event) =>
              onChange({ ...values, courseType: event.target.value })
            }
            className={FIELD_CLASSES}
          >
            <option value="">{isAr ? "كل الأنواع" : "Any course type"}</option>
            {courseTypes.map((type) => (
              <option key={type} value={type}>
                {courseTypeLabel(type, isAr)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="border-border-subtle mt-3 flex flex-wrap items-end justify-between gap-4 border-t pt-3">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="discovery-sort" className={LABEL_CLASSES}>
              {isAr ? "الترتيب" : "Sort"}
            </label>
            <select
              id="discovery-sort"
              value={values.sort}
              onChange={(event) =>
                handleSortChange(event.target.value as FilterValues["sort"])
              }
              className={FIELD_CLASSES}
            >
              <option value="name">{isAr ? "الاسم أبجدياً" : "Name"}</option>
              <option value="price_asc">
                {isAr ? "السعر: الأقل أولاً" : "Price: low to high"}
              </option>
              <option value="price_desc">
                {isAr ? "السعر: الأعلى أولاً" : "Price: high to low"}
              </option>
            </select>
          </div>

          <div>
            <label htmlFor="discovery-currency" className={LABEL_CLASSES}>
              {isAr ? "العملة" : "Prices in"}
            </label>
            <select
              id="discovery-currency"
              value={values.currency}
              onChange={(event) => handleCurrencyChange(event.target.value)}
              aria-describedby={
                sortingByPrice ? "discovery-currency-note" : undefined
              }
              className={FIELD_CLASSES}
            >
              <option value="">{isAr ? "كل العملات" : "Any currency"}</option>
              {currencies.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="text-ink-muted hover:text-ink text-sm underline-offset-2 hover:underline"
        >
          {isAr ? "إعادة تعيين الفلاتر" : "Reset filters"}
        </button>
      </div>

      {sortingByPrice && (
        <p id="discovery-currency-note" className="text-ink-muted mt-3 text-sm">
          {isAr
            ? `الترتيب حسب السعر يعرض المعاهد التي تسعّر بـ ${values.currency} فقط. لا تتم مقارنة المبالغ بين العملات المختلفة.`
            : `Sorted by price in ${values.currency}, showing only schools that price in ${values.currency}. Amounts are never converted between currencies.`}
        </p>
      )}

      <p className="text-ink-muted mt-3 text-sm">
        {isAr
          ? "تستند الأسعار المعروضة إلى المبالغ التي يذكرها كل معهد."
          : "Prices shown reflect amounts reported by each school."}
      </p>
    </div>
  );
}
