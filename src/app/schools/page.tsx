import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ActiveFilters } from "@/components/discovery/ActiveFilters";
import { FilterPanel } from "@/components/discovery/FilterPanel";
import { ResultsHeader } from "@/components/discovery/ResultsHeader";
import {
  ResultsLinks,
  ResultsSettle,
} from "@/components/discovery/results-transition";
import { SchoolList } from "@/components/discovery/SchoolList";
import {
  DISCOVERY_COPY,
  fieldErrorText,
} from "@/components/discovery/search-copy";
import {
  activeFilterKeys,
  buildActiveFilters,
  buildSearchHref,
  FIELD_ERROR_ORDER,
  hasFieldErrors,
  parseSearch,
  toServiceParams,
  withoutFilter,
  type ActiveFilterKey,
  type FilterValues,
} from "@/components/discovery/search-filters";
import { buttonClassName } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import { TextLink } from "@/components/ui/text-link";
import { pageMetadata } from "@/components/seo/page-metadata";
import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import { localizedHref } from "@/lib/locale-path";
import { readDestinations } from "@/lib/read-destinations";
import { anonymousActor, type Actor } from "@/server/auth/context";
import { canKeepShortlist } from "@/server/domain/shortlist";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";
import { ShortlistService } from "@/server/services/shortlist.service";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  const copy = DISCOVERY_COPY[locale].page;
  return pageMetadata({
    locale,
    path: "/schools",
    title: copy.title,
    description: copy.description,
  });
}

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearch = new SchoolSearchService();
const shortlist = new ShortlistService();

type SearchParams = Record<string, string | string[] | undefined>;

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

/**
 * When a search finds nothing, which single filter, taken off, would find
 * something, and how much. Asked of the service (a count per candidate), not
 * guessed, so the suggestion is true. Only the three best are kept.
 */
async function loosenings(filters: FilterValues, keys: ActiveFilterKey[]) {
  const settled = await Promise.allSettled(
    keys.map(async (key) => {
      const looser = withoutFilter(filters, key);
      const result = await schoolSearch.search(anonymousActor, {
        ...toServiceParams(looser, 1),
        pageSize: 1,
      });
      return { key, total: result.pagination.totalItems };
    }),
  );
  return settled
    .flatMap((entry) =>
      entry.status === "fulfilled" && entry.value.total > 0
        ? [entry.value]
        : [],
    )
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);
}

/** The signed-in visitor's saved rows, by school. Never takes the page down. */
async function savedRows(
  actor: Actor,
): Promise<ReadonlyMap<string, readonly string[]>> {
  const bySchool = new Map<string, string[]>();
  if (actor.kind !== "user") return bySchool;
  try {
    for (const entry of await shortlist.list(actor)) {
      bySchool.set(entry.school.id, [
        ...(bySchool.get(entry.school.id) ?? []),
        entry.id,
      ]);
    }
  } catch {
    // The hearts show as unsaved; saving still works.
  }
  return bySchool;
}

export default async function SchoolsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const parsed = parseSearch(await searchParams);
  const locale = await currentLocale();
  const to = (path: string) => localizedHref(path, locale);
  // A plain form post (blank fields, major-unit price boxes, page=1) lands on
  // the clean address, so what is in the bar is what is being searched. In the
  // visitor's language: a redirect must not change it.
  if (parsed.canonicalHref) redirect(to(parsed.canonicalHref));

  const { filters, page, errors, priceBoxes } = parsed;
  const [catalogue, actor] = await Promise.all([
    readDestinations(),
    currentActor(),
  ]);
  const copy = DISCOVERY_COPY[locale];

  const results = hasFieldErrors(errors)
    ? ({ fieldErrors: true } as const)
    : await safeSearch(filters, page);

  // A page past the end (a stale link after the catalogue shrank) is the last
  // page, not an empty list under a non-zero count.
  if (
    "pagination" in results &&
    results.pagination.totalPages > 0 &&
    page > results.pagination.totalPages
  ) {
    redirect(to(buildSearchHref(filters, results.pagination.totalPages)));
  }

  const chips = buildActiveFilters(
    filters,
    {
      countries: catalogue.countries,
      copy: copy.chips,
    },
    locale,
  );
  const returnTo = to(buildSearchHref(filters, page));

  const hearts =
    actor.kind !== "user" || canKeepShortlist(actor.role)
      ? {
          signedIn: actor.kind === "user",
          itemIdsBySchool: await savedRows(actor),
          returnTo,
        }
      : undefined;

  const empty = "data" in results && results.data.length === 0;

  // What a screen reader hears when the results change: one persistent line
  // whose text is always set. It must exist in every state (results, none,
  // field errors, invalid), because a live region that mounts together with
  // its message, or is removed with its state, is not reliably announced.
  const announcement =
    "fieldErrors" in results
      ? copy.page.fieldErrorsTitle
      : "error" in results
        ? copy.page.invalidTitle
        : results.data.length === 0
          ? chips.length === 0
            ? copy.empty.noCatalogueTitle
            : copy.empty.title
          : copy.results.count(results.pagination.totalItems);
  const suggestions =
    empty && chips.length > 1
      ? await loosenings(filters, activeFilterKeys(filters))
      : [];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <h1 className="text-h1 font-semibold text-balance rtl:tracking-normal">
          {copy.page.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-2xl text-base">
          {copy.page.lead}
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8">
          <FilterPanel
            values={filters}
            priceBoxes={priceBoxes}
            errors={errors}
            countries={catalogue.countries}
            currencies={catalogue.currencies}
            courseTypes={catalogue.courseTypes}
            locale={locale}
          />

          <section aria-label={copy.results.region} className="min-w-0">
            {/* The one region a filter or sort change cross-fades (a view
                transition, where supported; see results-transition.tsx). */}
            <div data-vt-scope="results" className="flex flex-col gap-4">
              <ResultsSettle signature={returnTo} />
              <p
                role="status"
                aria-live="polite"
                aria-atomic="true"
                data-results-announcement
                className="sr-only"
              >
                {announcement}
              </p>
              <ResultsLinks>
                <ActiveFilters filters={chips} locale={locale} />
              </ResultsLinks>

              {"fieldErrors" in results ? (
                <FieldErrorsAlert
                  messages={FIELD_ERROR_ORDER.flatMap((field) => {
                    const key = errors[field];
                    return key
                      ? [fieldErrorText(locale, key, filters.currency)]
                      : [];
                  })}
                  locale={locale}
                />
              ) : "error" in results ? (
                <InvalidSearch message={results.error} locale={locale} />
              ) : results.data.length === 0 ? (
                chips.length === 0 ? (
                  <EmptyState
                    title={copy.empty.noCatalogueTitle}
                    description={copy.empty.noCatalogueDescription}
                    icon="search"
                  />
                ) : (
                  <EmptyState
                    title={copy.empty.title}
                    description={copy.empty.description}
                    icon="search"
                    action={
                      <div className="flex flex-col items-center gap-5">
                        <Link
                          href={to("/schools")}
                          className={buttonClassName("primary")}
                        >
                          {copy.empty.reset}
                        </Link>
                        <TextLink
                          href={to("/advisor")}
                          className="inline-flex min-h-9 items-center text-sm pointer-coarse:min-h-11"
                        >
                          {copy.empty.advisor}
                        </TextLink>
                        {suggestions.length > 0 && (
                          <div>
                            <p className="text-ink-muted text-sm">
                              {copy.empty.suggestions}
                            </p>
                            <ul className="mt-2 grid gap-1">
                              {suggestions.map((suggestion) => {
                                const chip = chips.find(
                                  (c) => c.key === suggestion.key,
                                );
                                if (!chip) return null;
                                const [before, after] = copy.empty.suggestion(
                                  suggestion.total,
                                );
                                return (
                                  <li key={suggestion.key}>
                                    <TextLink
                                      href={to(chip.href)}
                                      className="inline-flex min-h-9 items-center text-sm pointer-coarse:min-h-11"
                                    >
                                      {/* One span: the link is a flex box, and
                                          its children would otherwise be
                                          separate items read with gaps. */}
                                      <span>
                                        {before}
                                        <bdi>{chip.label}</bdi>
                                        {after}
                                      </span>
                                    </TextLink>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}
                      </div>
                    }
                  />
                )
              ) : (
                <>
                  <ResultsHeader
                    total={results.pagination.totalItems}
                    page={results.pagination.currentPage}
                    pageSize={results.pagination.itemsPerPage}
                    values={filters}
                    locale={locale}
                  />
                  <SchoolList
                    schools={results.data}
                    locale={locale}
                    saving={hearts}
                  />
                  <Pagination
                    page={results.pagination.currentPage}
                    totalPages={results.pagination.totalPages}
                    href={(target) => to(buildSearchHref(filters, target))}
                    locale={locale}
                    className="mt-4"
                  />
                </>
              )}
            </div>
          </section>
        </div>
      </Container>
    </main>
  );
}

function AlertCard({
  title,
  children,
  locale,
}: {
  title: string;
  children: React.ReactNode;
  locale: Locale;
}) {
  const copy = DISCOVERY_COPY[locale].page;
  return (
    <div
      role="alert"
      className="border-line bg-surface-sunken rounded-card border p-6"
    >
      <div className="flex items-start gap-3">
        <Icon
          name="alert-triangle"
          size={22}
          className="text-danger mt-0.5 shrink-0"
        />
        <div className="min-w-0">
          <h2 className="text-h3 font-semibold rtl:tracking-normal">{title}</h2>
          {children}
          <TextLink
            href={localizedHref("/schools", locale)}
            className="mt-4 inline-flex min-h-9 items-center text-sm pointer-coarse:min-h-11"
          >
            {copy.newSearch}
          </TextLink>
        </div>
      </div>
    </div>
  );
}

/** Mistakes the page found itself, in the visitor's language. */
function FieldErrorsAlert({
  messages,
  locale,
}: {
  messages: string[];
  locale: Locale;
}) {
  const copy = DISCOVERY_COPY[locale].page;
  return (
    <AlertCard title={copy.fieldErrorsTitle} locale={locale}>
      <ul className="text-ink-muted mt-1 grid gap-1 text-sm">
        {messages.map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
    </AlertCard>
  );
}

/**
 * The service's own rejection of a value the page cannot judge. Its message is
 * in English, names the parameter that was wrong (the useful part), and is
 * isolated so its punctuation stays put inside an Arabic page.
 */
function InvalidSearch({
  message,
  locale,
}: {
  message: string;
  locale: Locale;
}) {
  return (
    <AlertCard title={DISCOVERY_COPY[locale].page.invalidTitle} locale={locale}>
      <p className="text-ink-muted mt-1 text-sm">
        <bdi lang="en">{message}</bdi>
      </p>
    </AlertCard>
  );
}
