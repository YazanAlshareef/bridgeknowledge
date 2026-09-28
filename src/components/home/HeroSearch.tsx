import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import type { Locale } from "@/lib/locale";
import type { DestinationsResult } from "@/server/services/destinations.types";

import { HOME_COPY } from "./home-copy";

const FIELD =
  "border-border-subtle bg-surface text-ink placeholder-ink-muted focus:border-primary rounded-token w-full border px-3 py-2.5 text-base focus:outline-none";
const LABEL = "text-ink mb-1 block text-sm font-medium";

/**
 * The "get started" search — LSI's quote widget, made into a real search.
 *
 * A plain GET form to `/schools`, so it works before JavaScript loads and the
 * result is a linkable URL. Its field names ARE the search API's parameter
 * names (`name`, `country`, `courseType`), so the results page reads them
 * straight back. Empty fields submit as `name=` and are ignored there.
 *
 * Options come from the live catalogue, so nothing here can lead to an empty
 * page by construction — no destination or course type without schools.
 */
export function HeroSearch({
  locale,
  catalogue,
}: {
  locale: Locale;
  catalogue: DestinationsResult;
}) {
  const copy = HOME_COPY[locale];
  const isAr = locale === "ar";

  return (
    <form
      action="/schools"
      method="get"
      className="border-border-subtle bg-surface-raised rounded-token-lg border p-4 sm:p-5"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="home-search-name" className={LABEL}>
            {copy.searchLabel}
          </label>
          <input
            id="home-search-name"
            name="name"
            type="search"
            placeholder={copy.searchPlaceholder}
            className={FIELD}
          />
        </div>

        <div>
          <label htmlFor="home-search-country" className={LABEL}>
            {copy.destinationLabel}
          </label>
          <select
            id="home-search-country"
            name="country"
            defaultValue=""
            className={FIELD}
          >
            <option value="">{copy.anyDestination}</option>
            {catalogue.countries.map((country) => (
              <option key={country.code} value={country.code}>
                {isAr ? (country.nameAr ?? country.nameEn) : country.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="home-search-course-type" className={LABEL}>
            {copy.courseTypeLabel}
          </label>
          <select
            id="home-search-course-type"
            name="courseType"
            defaultValue=""
            className={FIELD}
          >
            <option value="">{copy.anyCourseType}</option>
            {catalogue.courseTypes.map((type) => (
              <option key={type} value={type}>
                {courseTypeLabel(type, isAr)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        type="submit"
        className="bg-primary text-ink-inverted hover:bg-primary-hover rounded-token mt-4 w-full px-5 py-3 text-base font-semibold sm:w-auto"
      >
        {copy.searchButton}
      </button>
    </form>
  );
}
