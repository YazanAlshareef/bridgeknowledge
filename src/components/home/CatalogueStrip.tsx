import { Container } from "@/components/ui/container";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";
import type { DestinationsResult } from "@/server/services/destinations.types";

import { HOME_COPY } from "./home-copy";

/**
 * Four figures about the catalogue, on one row between hairlines.
 *
 * The only numbers on the homepage, and every one is COUNTED from the
 * database on this request (D-0030: a catalogue strip is allowed only when
 * every number is computed). No "10,000+ students", no rounded-up partner
 * count. If a figure is not computable it is not shown, and with no schools
 * listed the whole strip is omitted rather than reading "0 schools".
 *
 * Static: no counter animates up, because a number that counts up from zero
 * is a number that was on screen as the wrong value first. Digits are
 * `tabular-nums`. The label is the `dt` and stays first in the DOM (the order
 * a screen reader pairs them); `flex-col-reverse` puts the figure above it.
 */
export function CatalogueStrip({
  locale,
  catalogue,
}: {
  locale: Locale;
  catalogue: DestinationsResult;
}) {
  const copy = HOME_COPY[locale];

  const schools = catalogue.countries.reduce((n, c) => n + c.schoolCount, 0);
  if (schools === 0) return null;
  const cities = catalogue.countries.reduce((n, c) => n + c.cities.length, 0);

  const stats = [
    { value: schools, label: copy.statSchools },
    { value: catalogue.countries.length, label: copy.statDestinations },
    { value: cities, label: copy.statCities },
    { value: catalogue.courseTypes.length, label: copy.statCourseTypes },
  ];

  // Each figure is a card with a coloured top edge, alternating the two accents (v2).
  const EDGES = [
    "border-t-accent",
    "border-t-accent-2",
    "border-t-accent",
    "border-t-accent-2",
  ];
  const FIGURES = [
    "text-accent",
    "text-accent-2-strong",
    "text-accent",
    "text-accent-2-strong",
  ];

  return (
    <section aria-labelledby="catalogue-heading">
      <Container className="pb-16 sm:pb-20">
        <h2
          id="catalogue-heading"
          className="text-eyebrow text-ink-muted mb-4 font-semibold uppercase rtl:tracking-normal rtl:normal-case"
        >
          {copy.statsLabel}
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {stats.map((stat, index) => (
            <div
              key={stat.label}
              className={cn(
                "border-line bg-surface rounded-card shadow-card flex flex-col-reverse gap-1 border border-t-4 p-5",
                EDGES[index],
              )}
            >
              <dt className="text-ink-muted text-sm">{stat.label}</dt>
              <dd
                className={cn(
                  "text-h1 font-semibold tabular-nums",
                  FIGURES[index],
                )}
              >
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}
