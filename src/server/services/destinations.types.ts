/**
 * Shapes returned by {@link DestinationsService}.
 *
 * Defined here rather than in the service for the same reason as
 * `school-search.types.ts`: the UI imports them too, and two copies of one
 * shape drift apart silently — typecheck compares each side against its own
 * copy and passes while the rendered page is wrong. That has happened on this
 * project once already.
 */

import type { CourseType } from "@/server/domain/enums";

export interface CityOption {
  id: string;
  nameEn: string;
  nameAr: string | null;
  slug: string;
  /** Schools this city would actually return from a search. */
  schoolCount: number;
}

export interface CountryOption {
  /** ISO 3166-1 alpha-2, lowercase — the value the search API expects. */
  code: string;
  nameEn: string;
  nameAr: string | null;
  slug: string;
  schoolCount: number;
  cities: CityOption[];
  /**
   * The ISO 4217 codes this country's schools actually bill in: the currencies
   * of the published courses of its listable schools, sorted by code. Never
   * empty (a country with no listable school is not listed at all).
   *
   * Searching `country` together with any of these returns at least one
   * school, which is what lets a UI default a budget currency from the chosen
   * country instead of guessing one. The country's own national currency is
   * not implied: a London school may bill in SAR.
   */
  currencies: string[];
}

export interface DestinationsResult {
  countries: CountryOption[];
  /**
   * Every currency the catalogue actually bills in, sorted by code.
   *
   * The search API treats `currency` as a filter AND as the axis for a price
   * sort, so a UI that offers a currency no school prices in offers a control
   * that can only ever return nothing. This list is what the UI may offer.
   *
   * It is a list of BILLING currencies — what each school charges in — not a
   * list of currencies the catalogue can be converted to. There is no
   * exchange rate anywhere in this system.
   */
  currencies: string[];
  /**
   * Course types at least one listable school actually teaches, in
   * `COURSE_TYPES` order. The same rule as `currencies` and as the empty
   * cities dropped above: a menu item that can only return "no schools
   * found" is a dead end, not an option.
   */
  courseTypes: CourseType[];
}
