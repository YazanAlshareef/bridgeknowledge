import type { Metadata } from "next";
import Link from "next/link";

import {
  EmptyState,
  SchoolList,
  type FilterValues,
} from "@/components/discovery";
import { Container } from "@/components/ui/container";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import { anonymousActor } from "@/server/auth/context";
import { AppError } from "@/server/errors";
import { DestinationsService } from "@/server/services/destinations.service";
import { SchoolSearchService } from "@/server/services/school-search.service";

import { SearchControls } from "./search-controls";

const COPY = {
  en: {
    title: "Find a school",
    description:
      "Search English language schools by destination, city, course type and price.",
    lead: "Every school below is listed with the accreditations it reports and the prices it publishes. Bridge Knowledge does not verify accreditation claims independently.",
    invalidTitle: "That search could not be run",
    newSearch: "Start a new search",
    pagesLabel: "Search results pages",
    previous: "Previous",
    next: "Next",
    pageOf: (current: number, total: number) => `Page ${current} of ${total}`,
  },
  ar: {
    title: "دوّر على معهد",
    description:
      "ابحث عن معاهد اللغة الإنجليزية حسب الوجهة والمدينة ونوع الدورة والسعر.",
    lead: "كل معهد هنا معروض مع الاعتمادات اللي يذكرها عن نفسه والأسعار اللي ينشرها. بريدج نولدج ما تتحقق من الاعتمادات بشكل مستقل.",
    invalidTitle: "ما قدرنا ننفذ هذا البحث",
    newSearch: "ابدأ بحث جديد",
    pagesLabel: "صفحات نتائج البحث",
    previous: "السابق",
    next: "التالي",
    pageOf: (current: number, total: number) => `صفحة ${current} من ${total}`,
  },
} satisfies Record<Locale, Record<string, unknown>>;

type SearchCopy = (typeof COPY)[Locale];

export async function generateMetadata(): Promise<Metadata> {
  const copy = COPY[await currentLocale()];
  return { title: copy.title, description: copy.description };
}

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearch = new SchoolSearchService();
const destinations = new DestinationsService();

type SearchParams = Record<string, string | string[] | undefined>;

/** First value only: `?city=a&city=b` is a malformed request, not a multi-select. */
function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/**
 * The student's level, passed straight through so a shared link such as
 * `/schools?level=B1` filters. Not validated here: an unknown value reaches
 * the service, which rejects it, and the page shows its invalid-search state
 * instead of silently ignoring the filter. Absent means no level filter.
 */
function readLevel(params: SearchParams): string {
  return one(params.level);
}

/**
 * The price and length bounds, passed straight through (as strings, the way
 * the API takes them) so a link from the homepage's guided finder such as
 * `/schools?currency=GBP&maxPrice=30000&minDuration=5&maxDuration=12` is
 * honoured instead of silently listing schools outside the visitor's answers.
 * Like `level`, they are not validated here: a bad value reaches the service,
 * which rejects it, and the page shows its invalid-search state. The filter
 * bar does not offer them yet (W4 replaces it), so changing another filter
 * there still drops them.
 */
const RANGE_PARAMS = [
  "minPrice",
  "maxPrice",
  "minDuration",
  "maxDuration",
] as const;

function readRange(params: SearchParams): Record<string, string> {
  const range: Record<string, string> = {};
  for (const key of RANGE_PARAMS) {
    const value = one(params[key]);
    if (value) range[key] = value;
  }
  return range;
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
  level: string,
  range: Record<string, string>,
): Record<string, string | number> {
  return {
    page,
    ...range,
    ...(level ? { level } : {}),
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

  const [catalogue, results, locale] = await Promise.all([
    destinations.list(anonymousActor),
    safeSearch(filters, page, readLevel(params), readRange(params)),
    currentLocale(),
  ]);
  const copy = COPY[locale];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-2 max-w-2xl text-base">{copy.lead}</p>

        <div className="mt-6">
          <SearchControls
            values={filters}
            destinations={catalogue.countries}
            currencies={catalogue.currencies}
            courseTypes={catalogue.courseTypes}
            locale={locale}
          />
        </div>

        <div className="mt-8">
          {"error" in results ? (
            <InvalidSearch message={results.error} copy={copy} />
          ) : results.data.length === 0 ? (
            <EmptyState locale={locale} />
          ) : (
            <>
              <SchoolList schools={results.data} locale={locale} />
              <Pagination
                currentPage={results.pagination.currentPage}
                totalPages={results.pagination.totalPages}
                params={params}
                copy={copy}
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
async function safeSearch(
  filters: FilterValues,
  page: number,
  level: string,
  range: Record<string, string>,
) {
  try {
    return await schoolSearch.search(
      anonymousActor,
      toServiceParams(filters, page, level, range),
    );
  } catch (caught) {
    if (caught instanceof AppError && caught.code === "validation_failed") {
      return { error: caught.publicMessage };
    }
    throw caught;
  }
}

function InvalidSearch({
  message,
  copy,
}: {
  message: string;
  copy: SearchCopy;
}) {
  return (
    <div
      role="alert"
      className="rounded-token-lg border-danger/30 bg-danger/10 border p-6"
    >
      <h2 className="text-danger text-base font-semibold">
        {copy.invalidTitle}
      </h2>
      {/* The service's own message, in English: it names the parameter
          that was wrong, which is the useful part. Isolated so its
          punctuation stays put inside an Arabic page. */}
      <p className="text-ink-muted mt-1 text-sm">
        <bdi lang="en">{message}</bdi>
      </p>
      <Link
        href="/schools"
        className="text-primary mt-4 inline-block text-sm hover:underline"
      >
        {copy.newSearch}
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
  copy,
}: {
  currentPage: number;
  totalPages: number;
  params: SearchParams;
  copy: SearchCopy;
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
      aria-label={copy.pagesLabel}
      className="mt-8 flex items-center justify-between gap-4"
    >
      {currentPage > 1 ? (
        // `rtl:rotate-180` rather than a different glyph: the arrow points
        // back, and "back" is the other way in Arabic.
        <Link href={href(currentPage - 1)} className={linkClasses}>
          <span aria-hidden="true" className="inline-block rtl:rotate-180">
            ←
          </span>{" "}
          {copy.previous}
        </Link>
      ) : (
        <span />
      )}

      <span className="text-ink-muted text-sm tabular-nums">
        {copy.pageOf(currentPage, totalPages)}
      </span>

      {currentPage < totalPages ? (
        <Link href={href(currentPage + 1)} className={linkClasses}>
          {copy.next}{" "}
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
