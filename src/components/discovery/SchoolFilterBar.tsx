"use client";

import { direction, type Locale } from "@/lib/locale";

export interface CountryFilterOption {
  code: string;
  nameEn: string;
  nameAr: string | null;
}

export interface CityFilterOption {
  id: string;
  countryCode: string;
  nameEn: string;
  nameAr: string | null;
}

export interface FilterValues {
  searchQuery: string;
  countryCode: string;
  cityId: string;
  sortBy: string;
}

export interface SchoolFilterBarProps {
  values: FilterValues;
  availableCountries: CountryFilterOption[];
  availableCities: CityFilterOption[];
  locale?: Locale;
  onChange: (newValues: FilterValues) => void;
  onReset: () => void;
}

const FIELD_CLASSES =
  "border-border-subtle bg-surface text-ink placeholder-ink-muted focus:border-primary w-full rounded-token border px-3 py-2 text-sm focus:outline-none";

/**
 * Client-side filter controls: text search, country/city and sort order.
 * Fully controlled — it holds no state of its own, so the caller (a server
 * component's client wrapper, typically) owns the query string.
 */
export function SchoolFilterBar({
  values,
  availableCountries,
  availableCities,
  locale = "en",
  onChange,
  onReset,
}: SchoolFilterBarProps) {
  const isAr = locale === "ar";

  const citiesInCountry = values.countryCode
    ? availableCities.filter((city) => city.countryCode === values.countryCode)
    : availableCities;

  return (
    <div
      dir={direction(locale)}
      lang={locale}
      className="border-border-subtle bg-surface-raised rounded-token-lg w-full border p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <label
            htmlFor="discovery-search"
            className="text-ink mb-1 block text-sm font-medium"
          >
            {isAr ? "البحث بالاسم أو المدينة" : "Search by name or location"}
          </label>
          <input
            id="discovery-search"
            type="text"
            value={values.searchQuery}
            onChange={(event) =>
              onChange({ ...values, searchQuery: event.target.value })
            }
            placeholder={isAr ? "مثال: لندن، دبلن..." : "e.g. London, Dublin…"}
            className={FIELD_CLASSES}
          />
        </div>

        <div>
          <label
            htmlFor="discovery-country"
            className="text-ink mb-1 block text-sm font-medium"
          >
            {isAr ? "الدولة" : "Country"}
          </label>
          <select
            id="discovery-country"
            value={values.countryCode}
            onChange={(event) =>
              // Changing country invalidates a previously chosen city.
              onChange({
                ...values,
                countryCode: event.target.value,
                cityId: "",
              })
            }
            className={FIELD_CLASSES}
          >
            <option value="">
              {isAr ? "جميع الوجهات" : "All destinations"}
            </option>
            {availableCountries.map((country) => (
              <option key={country.code} value={country.code}>
                {isAr ? (country.nameAr ?? country.nameEn) : country.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="discovery-city"
            className="text-ink mb-1 block text-sm font-medium"
          >
            {isAr ? "المدينة" : "City"}
          </label>
          <select
            id="discovery-city"
            value={values.cityId}
            onChange={(event) =>
              onChange({ ...values, cityId: event.target.value })
            }
            disabled={citiesInCountry.length === 0}
            className={`${FIELD_CLASSES} disabled:opacity-50`}
          >
            <option value="">{isAr ? "جميع المدن" : "All cities"}</option>
            {citiesInCountry.map((city) => (
              <option key={city.id} value={city.id}>
                {isAr ? (city.nameAr ?? city.nameEn) : city.nameEn}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="border-border-subtle mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <div>
          <label
            htmlFor="discovery-sort"
            className="text-ink-muted me-2 text-sm"
          >
            {isAr ? "الترتيب:" : "Sort:"}
          </label>
          <select
            id="discovery-sort"
            value={values.sortBy}
            onChange={(event) =>
              onChange({ ...values, sortBy: event.target.value })
            }
            className="border-border-subtle bg-surface text-ink focus:border-primary rounded-token border px-2 py-1 text-sm focus:outline-none"
          >
            <option value="recommended">
              {isAr ? "الترتيب الافتراضي" : "Recommended"}
            </option>
            <option value="price_asc">
              {isAr ? "السعر: الأقل أولاً" : "Price: low to high"}
            </option>
            <option value="price_desc">
              {isAr ? "السعر: الأعلى أولاً" : "Price: high to low"}
            </option>
            <option value="name_asc">
              {isAr ? "الاسم أبجدياً" : "Name: A–Z"}
            </option>
          </select>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="text-ink-muted hover:text-ink text-sm underline-offset-2 hover:underline"
        >
          {isAr ? "إعادة تعيين الفلاتر" : "Reset filters"}
        </button>
      </div>

      <p className="text-ink-muted mt-3 text-sm">
        {isAr
          ? "تستند الأسعار المعروضة إلى المبالغ التي يذكرها كل معهد."
          : "Prices shown reflect amounts reported by each school."}
      </p>
    </div>
  );
}
