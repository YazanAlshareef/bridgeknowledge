"use client";

import { useEffect, useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

interface Match {
  id: string;
  name: string;
  city: { nameEn: string | null; nameAr: string | null };
  country: { nameEn: string; nameAr: string | null };
}

const COPY = {
  en: {
    label: "Which school are you representing?",
    hint: "Type at least two letters of the school's name.",
    searching: "Searching…",
    none: "No listed school matches that name.",
    failed: "The search did not work. Try again.",
  },
  ar: {
    label: "أي معهد تمثّل؟",
    hint: "اكتب حرفين على الأقل من اسم المعهد.",
    searching: "جارٍ البحث…",
    none: "ما لقينا معهد معروض بهالاسم.",
    failed: "تعذّر البحث. حاول مرة أخرى.",
  },
} satisfies Record<Locale, Record<string, string>>;

/** The search box's id, so a form error can send focus to it. */
export const SCHOOL_SEARCH_ID = "auth-school-search";

/** Wait this long after the last keystroke before searching. */
const DEBOUNCE_MS = 250;
const MIN_LENGTH = 2;

/**
 * Find the school a registrant is claiming, by name.
 *
 * Replaces a `<select>` of the first 50 schools (the search API's page cap),
 * which made every school past the fiftieth impossible to claim. This asks
 * the same public search the site uses (`GET /api/v1/schools?name=`) as the
 * person types, so any listed school can be found.
 *
 * Results are radio buttons named `schoolId`: they submit with the form like
 * any other field, are required, and need no custom listbox keyboard code.
 */
export function SchoolPicker({
  locale = "en",
  error,
}: {
  locale?: Locale;
  /** "Choose the school", when the form was sent with none chosen. */
  error?: string;
}) {
  const copy = COPY[locale];
  const isAr = locale === "ar";
  const statusId = useId();
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const name = query.trim();
    if (name.length < MIN_LENGTH) return;

    // Each keystroke cancels the previous search, so a slow early answer
    // can never overwrite the results for what was typed last.
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setFailed(false);
      try {
        const response = await fetch(
          `/api/v1/schools?name=${encodeURIComponent(name)}&pageSize=8`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error(String(response.status));
        const payload = await response.json();
        setMatches(payload.data.data as Match[]);
      } catch (caught) {
        if ((caught as Error).name !== "AbortError") setFailed(true);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const place = (match: Match) =>
    isAr
      ? `${match.city.nameAr ?? match.city.nameEn ?? ""}، ${match.country.nameAr ?? match.country.nameEn}`
      : `${match.city.nameEn ?? ""}, ${match.country.nameEn}`;

  const showResults = query.trim().length >= MIN_LENGTH;

  return (
    <div>
      <Input
        id={SCHOOL_SEARCH_ID}
        type="search"
        label={copy.label}
        hint={copy.hint}
        error={error}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        required
        // A typeahead, not something the browser can remember.
        autoComplete="off"
        enterKeyHint="search"
        // A school is searched by its English name or an Arabic one.
        dir="auto"
      />

      {/* Announced as it changes, so a screen-reader user hears that
          results arrived (or that there were none). */}
      <div aria-live="polite" id={statusId} className="mt-2">
        {showResults && searching && (
          <p className="text-ink-muted text-sm">{copy.searching}</p>
        )}
        {showResults && failed && (
          <p className="text-danger text-sm">{copy.failed}</p>
        )}
        {showResults && !searching && matches?.length === 0 && (
          <p className="text-ink-muted text-sm">{copy.none}</p>
        )}
      </div>

      {showResults && matches && matches.length > 0 && (
        <fieldset className="mt-2 space-y-2">
          <legend className="sr-only">{copy.label}</legend>
          {matches.map((match) => (
            <label
              key={match.id}
              className={cn(
                "border-control-border bg-surface rounded-control flex min-h-12 items-center gap-3 border px-3 py-2.5 text-base sm:text-sm",
                "has-checked:border-accent has-checked:bg-accent-subtle has-focus-visible:outline-focus has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                "ease-standard transition-colors duration-120",
              )}
            >
              <input
                type="radio"
                name="schoolId"
                value={match.id}
                required
                className="accent-accent size-5 shrink-0 focus-visible:outline-none"
              />
              <span className="text-ink min-w-0">
                <bdi>{match.name}</bdi>
                <span className="text-ink-muted"> · {place(match)}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
