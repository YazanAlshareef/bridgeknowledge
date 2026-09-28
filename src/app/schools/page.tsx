import type { Metadata } from "next";
import Link from "next/link";

import {
  EmptyState,
  SchoolList,
  type FilterValues,
} from "@/components/discovery";
import { Container } from "@/components/ui/container";
import { anonymousActor } from "@/server/auth/context";
import { AppError } from "@/server/errors";
import { DestinationsService } from "@/server/services/destinations.service";
import { SchoolSearchService } from "@/server/services/school-search.service";

import { SearchControls } from "./search-controls";

export const metadata: Metadata = {
  title: "Find a school",
  description:
    "Search accredited English language schools by destination, city and price.",
};

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearch = new SchoolSearchService();
const destinations = new DestinationsService();

type SearchParams = Record<string, string | string[] | undefined>;

/** First value only: `?city=a&city=b` is a malformed request, not a multi-select. */
function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function readFilters(params: SearchParams): FilterValues {
  const sort = one(params.sort);

  return {
    name: one(params.name),
    country: one(params.country),
    city: one(params.city),
    courseType: one(params.courseType),
    currency: one(params.currency),
    sort:
      sort === "price_asc" || sort === "price_desc" || sort === "name"
        ? sort
        : "name",
  };
}

/**
 * The service takes the API's parameter names, and rejects unknown keys under
 * a `.strict()` schema — so empty strings are omitted rather than sent as "".
 */
function toServiceParams(
  filters: FilterValues,
  page: number,
): Record<string, string | number> {
  return {
    page,
    ...(filters.name ? { name: filters.name } : {}),
    ...(filters.country ? { country: filters.country } : {}),
    ...(filters.city ? { city: filters.city } : {}),
    ...(filters.courseType ? { courseType: filters.courseType } : {}),
    ...(filters.currency ? { currency: filters.currency } : {}),
    ...(filters.sort !== "name" ? { sort: filters.sort } : {}),
  };
}

export default async function SchoolsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const filters = readFilters(params);
  const page = Number.parseInt(one(params.page), 10) || 1;

  const [catalogue, results] = await Promise.all([
    destinations.list(anonymousActor),
    safeSearch(filters, page),
  ]);

  return (
    <main lang="en" dir="ltr" className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          Find a school
        </h1>
        <p className="text-ink-muted mt-2 max-w-2xl text-base">
          Every school below is listed with the accreditations it reports and
          the prices it publishes. Bridge Knowledge does not verify
          accreditation claims independently.
        </p>

        <div className="mt-6">
          <SearchControls
            values={filters}
            destinations={catalogue.countries}
            currencies={catalogue.currencies}
            courseTypes={catalogue.courseTypes}
          />
        </div>

        <div className="mt-8">
          {"error" in results ? (
            <InvalidSearch message={results.error} />
          ) : results.data.length === 0 ? (
            <EmptyState />
          ) : (
            <>
              <SchoolList schools={results.data} />
              <Pagination
                currentPage={results.pagination.currentPage}
                totalPages={results.pagination.totalPages}
                params={params}
              />
            </>
          )}
        </div>
      </Container>
    </main>
  );
}

/**
 * A hand-edited query string is user input, and the service rejects bad input
 * by throwing. An unhandled throw here is a 500 error page for what is really
 * a correctable mistake, so the message is shown in place with the filters
 * still usable.
 */
async function safeSearch(filters: FilterValues, page: number) {
  try {
    return await schoolSearch.search(
      anonymousActor,
      toServiceParams(filters, page),
    );
  } catch (caught) {
    if (caught instanceof AppError && caught.code === "validation_failed") {
      return { error: caught.publicMessage };
    }
    throw caught;
  }
}

function InvalidSearch({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-token-lg border-danger/30 bg-danger/10 border p-6"
    >
      <h2 className="text-danger text-base font-semibold">
        That search could not be run
      </h2>
      <p className="text-ink-muted mt-1 text-sm">{message}</p>
      <Link
        href="/schools"
        className="text-primary mt-4 inline-block text-sm hover:underline"
      >
        Start a new search
      </Link>
    </div>
  );
}

/**
 * Links, not buttons: a page of results is a distinct address, so it should be
 * openable in a new tab and reachable without JavaScript.
 */
function Pagination({
  currentPage,
  totalPages,
  params,
}: {
  currentPage: number;
  totalPages: number;
  params: SearchParams;
}) {
  if (totalPages <= 1) return null;

  const href = (page: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key !== "page" && typeof value === "string" && value) {
        query.set(key, value);
      }
    }
    if (page > 1) query.set("page", String(page));
    const qs = query.toString();
    return qs ? `/schools?${qs}` : "/schools";
  };

  const linkClasses =
    "border-border-subtle text-ink rounded-token hover:bg-surface-muted border px-3 py-2 text-sm";

  return (
    <nav
      aria-label="Search results pages"
      className="mt-8 flex items-center justify-between gap-4"
    >
      {currentPage > 1 ? (
        // `rtl:rotate-180` rather than a different glyph: the arrow points
        // back, and "back" is the other way in Arabic.
        <Link href={href(currentPage - 1)} className={linkClasses}>
          <span aria-hidden="true" className="inline-block rtl:rotate-180">
            ←
          </span>{" "}
          Previous
        </Link>
      ) : (
        <span />
      )}

      <span className="text-ink-muted text-sm tabular-nums">
        Page {currentPage} of {totalPages}
      </span>

      {currentPage < totalPages ? (
        <Link href={href(currentPage + 1)} className={linkClasses}>
          Next{" "}
          <span aria-hidden="true" className="inline-block rtl:rotate-180">
            →
          </span>
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
