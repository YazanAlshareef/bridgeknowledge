"use client";

import { useEffect, useId, useState } from "react";

import { FIELD_CLASS, LABEL_CLASS } from "@/components/ui/field";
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
    searching: "جاري البحث…",
    none: "ما لقينا معهد معروض بهالاسم.",
    failed: "ما زبط البحث، حاول مرة ثانية.",
  },
} satisfies Record<Locale, Record<string, string>>;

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
export function SchoolPicker({ locale = "en" }: { locale?: Locale }) {
  const copy = COPY[locale];
  const isAr = locale === "ar";
  const inputId = useId();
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
      } catch (error) {
        if ((error as Error).name !== "AbortError") setFailed(true);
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
      <label htmlFor={inputId} className={LABEL_CLASS}>
        {copy.label}
      </label>
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete="off"
        aria-describedby={`${inputId}-hint`}
        className={FIELD_CLASS}
      />
      <p id={`${inputId}-hint`} className="text-ink-muted mt-1 text-sm">
        {copy.hint}
      </p>

      {/* Announced as it changes, so a screen-reader user hears that
          results arrived (or that there were none). */}
      <div aria-live="polite" className="mt-2">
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
              className="border-border-subtle rounded-token flex cursor-pointer items-center gap-3 border px-3 py-2 text-sm"
            >
              <input
                type="radio"
                name="schoolId"
                value={match.id}
                required
                className="accent-primary"
              />
              <span className="text-ink">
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
