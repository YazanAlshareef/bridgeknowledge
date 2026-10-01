import { describe, expect, it } from "vitest";

import { EMPTY_FILTERS } from "@/components/discovery/search-filters";
import {
  toServiceParams,
  withSort,
  type FilterValues,
} from "@/components/discovery/search-filters";
import { anonymousActor } from "@/server/auth/context";
import { COURSE_TYPES } from "@/server/domain/enums";
import { DestinationsService } from "@/server/services/destinations.service";
import { SchoolSearchService } from "@/server/services/school-search.service";

/**
 * The filter bar's contract with the search API.
 *
 * This is the regression test for the defect that made the search page
 * impossible to ship: the bar emitted `searchQuery`, `cityId` (a UUID) and
 * `sortBy`, while the service takes `name`, `city` (a slug) and `sort` under a
 * `.strict()` schema. Every one of those was a 422, and nothing caught it
 * because the two sides were never checked against each other — the component
 * compiled, the service compiled, and no test made them speak.
 *
 * So these tests make them speak. Every value the UI can emit is fed to the
 * real service.
 */

const search = new SchoolSearchService();
const destinations = new DestinationsService();
const actor = anonymousActor;

/** Every sort the bar offers, mirroring its `<option value>` list. */
const UI_SORT_OPTIONS: FilterValues["sort"][] = [
  "name",
  "price_asc",
  "price_desc",
];

describe("filter bar values are accepted by the search API", () => {
  it("accepts the filter bar's default state", async () => {
    // EMPTY_FILTERS is what "Reset filters" produces, so it is the single
    // most-travelled request the page makes.
    await expect(
      search.search(actor, omitEmpty(EMPTY_FILTERS)),
    ).resolves.toBeDefined();
  });

  it("names every filter after an API parameter", () => {
    // A key here that the API does not know is a 422 under `.strict()`. This
    // catches a rename on either side at the point it happens, rather than
    // when someone opens the page.
    const API_PARAMETERS = new Set([
      "page",
      "pageSize",
      "name",
      "country",
      "city",
      "courseType",
      "minPrice",
      "maxPrice",
      "currency",
      "priceUnit",
      "minDuration",
      "maxDuration",
      "level",
      "sort",
    ]);

    for (const key of Object.keys(EMPTY_FILTERS)) {
      expect(
        API_PARAMETERS.has(key),
        `filter "${key}" is not a search API parameter`,
      ).toBe(true);
    }
  });

  it("accepts every sort option the bar offers", async () => {
    const { currencies } = await destinations.list(actor);
    const currency = currencies[0];
    expect(currency, "catalogue has no currencies to sort by").toBeDefined();

    for (const sort of UI_SORT_OPTIONS) {
      // The bar fills the currency in whenever a price sort is chosen; this
      // mirrors that behaviour, and would fail if the bar stopped doing it.
      const params = sort === "name" ? { sort } : { sort, currency };

      await expect(
        search.search(actor, params),
        `sort "${sort}" was rejected`,
      ).resolves.toBeDefined();
    }
  });

  it("accepts every course type the bar offers", async () => {
    // Wired into the filter bar after the homepage started linking to
    // `/schools?courseType=...` from real course-type cards — the API
    // already accepted this parameter, but nothing in the UI ever sent it,
    // so a hand-typed link was the only way to exercise it.
    for (const courseType of COURSE_TYPES) {
      await expect(
        search.search(actor, { courseType }),
        `courseType "${courseType}" was rejected`,
      ).resolves.toBeDefined();
    }
  });

  it("accepts everything the page itself sends, with every filter on", async () => {
    // The page's own translation of the URL into service parameters, fed to
    // the real service: a key the page sends that the strict schema does not
    // know (`priceUnit` was one before the API had it) is a 422 on /schools.
    const filters: FilterValues = {
      name: "a",
      country: "gb",
      city: "london",
      courseType: "general_english",
      level: "B1",
      currency: "GBP",
      minPrice: "1000",
      maxPrice: "1000000",
      priceUnit: "per_week",
      minDuration: "1",
      maxDuration: "52",
      sort: "price_asc",
    };
    await expect(
      search.search(actor, toServiceParams(filters, 1)),
    ).resolves.toBeDefined();
    // And the sort control's own per-week price sort.
    await expect(
      search.search(
        actor,
        toServiceParams(
          withSort({ ...EMPTY_FILTERS, currency: "GBP" }, "price_desc"),
          1,
        ),
      ),
    ).resolves.toBeDefined();
  });

  it("accepts a real country and city pairing from destinations", async () => {
    const { countries } = await destinations.list(actor);
    const country = countries[0];
    const city = country?.cities[0];

    expect(city, "catalogue has no cities").toBeDefined();

    // `city` is the SLUG. Passing `city.id` here — which is what the bar used
    // to emit — must not quietly work, or the bug comes back unnoticed.
    const bySlug = await search.search(actor, {
      country: country.code,
      city: city!.slug,
    });
    expect(bySlug.pagination.totalItems).toBeGreaterThan(0);

    const byId = await search.search(actor, {
      country: country.code,
      city: city!.id,
    });
    expect(
      byId.pagination.totalItems,
      "a city UUID must not be accepted as a city slug",
    ).toBe(0);
  });
});

/** The page omits empty strings rather than sending `?name=`. */
function omitEmpty(filters: FilterValues): Record<string, string> {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== ""),
  );
}
