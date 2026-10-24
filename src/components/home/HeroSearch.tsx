import Link from "next/link";

import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Locale } from "@/lib/locale";
import type { DestinationsResult } from "@/server/services/destinations.types";

import { HOME_COPY } from "./home-copy";
import { localizedHref } from "@/lib/locale-path";

/**
 * The search question: "Where do you want to study English?".
 *
 * A plain GET form to `/schools`, so it works before JavaScript loads and the
 * result is a linkable URL. Its field names ARE the search API's parameter
 * names (`country`, `courseType`, `name`), so the results page reads them
 * straight back. An empty field submits as `country=` and is ignored there.
 *
 * It is the page's one primary action, on a light panel inside the ink band.
 * `data-surface` tells the focus ring the ground under it is light again, so
 * every control shows the cobalt ring rather than the band's light one. The
 * fields are the shared Select and Input (44px, a 3:1 `control-border`, 16px
 * text on a phone so iOS does not zoom).
 *
 * Options come from the live catalogue, so nothing here can lead to an empty
 * page by construction: no destination or course type without schools.
 */
export function HeroSearch({
  locale,
  catalogue,
}: {
  locale: Locale;
  catalogue: DestinationsResult;
}) {
  const copy = HOME_COPY[locale];
  const to = (path: string) => localizedHref(path, locale);
  const isAr = locale === "ar";

  return (
    <form
      action={to("/schools")}
      method="get"
      data-surface
      className="bg-surface text-ink rounded-panel p-5 sm:p-8"
    >
      <fieldset className="min-w-0">
        <legend className="text-h3 mb-5 font-semibold text-balance rtl:tracking-normal">
          {copy.searchLegend}
        </legend>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:items-end">
          <Select name="country" label={copy.destinationLabel} defaultValue="">
            <option value="">{copy.anyDestination}</option>
            {catalogue.countries.map((country) => (
              <option key={country.code} value={country.code}>
                {isAr ? (country.nameAr ?? country.nameEn) : country.nameEn}
              </option>
            ))}
          </Select>

          <Select
            name="courseType"
            label={copy.courseTypeLabel}
            defaultValue=""
          >
            <option value="">{copy.anyCourseType}</option>
            {catalogue.courseTypes.map((type) => (
              <option key={type} value={type}>
                {courseTypeLabel(type, isAr)}
              </option>
            ))}
          </Select>

          <Input
            name="name"
            type="search"
            label={copy.searchLabel}
            placeholder={copy.searchPlaceholder}
            autoComplete="off"
            enterKeyHint="search"
            dir="auto"
            wrapperClassName="md:col-span-2 lg:col-span-1"
          />

          <Button
            type="submit"
            iconStart="search"
            className="w-full md:col-span-2 lg:col-span-1 lg:w-auto lg:px-8"
          >
            {copy.searchButton}
          </Button>
        </div>
      </fieldset>

      <div className="border-line mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-5">
        {/* Both are plain links: the first jumps to the guided finder further
            down (which needs script, and says so if it is missing), the second
            is the unfiltered list. */}
        <a href="#finder" className={buttonClassName("link", "font-medium")}>
          {copy.helpMeChoose}
        </a>
        <Link
          href={to("/schools")}
          className={buttonClassName("link", "font-medium")}
        >
          {copy.browseAll}
        </Link>
      </div>
    </form>
  );
}
