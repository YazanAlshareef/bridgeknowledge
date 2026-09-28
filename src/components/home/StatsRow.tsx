import type { Locale } from "@/lib/locale";
import type { DestinationsResult } from "@/server/services/destinations.types";

import { HOME_COPY } from "./home-copy";

/**
 * Four figures about the catalogue — Masiratna's stats band, with the one
 * change that matters: every number here is COUNTED from the database on this
 * request. No "10,000+ students", no rounded-up partner count. If a figure
 * isn't computable, it isn't shown.
 */
export function StatsRow({
  locale,
  catalogue,
}: {
  locale: Locale;
  catalogue: DestinationsResult;
}) {
  const copy = HOME_COPY[locale];

  const schools = catalogue.countries.reduce((n, c) => n + c.schoolCount, 0);
  const cities = catalogue.countries.reduce((n, c) => n + c.cities.length, 0);

  const stats = [
    { value: schools, label: copy.statSchools },
    { value: catalogue.countries.length, label: copy.statDestinations },
    { value: cities, label: copy.statCities },
    { value: catalogue.courseTypes.length, label: copy.statCourseTypes },
  ];

  if (schools === 0) return null;

  return (
    <section aria-label={copy.statsLabel}>
      <dl className="border-border-subtle grid grid-cols-2 gap-y-2 border-y py-4 sm:grid-cols-4">
        {stats.map((stat) => (
          // dt stays first in the DOM (the pairing screen readers announce);
          // `order-2` just moves the label under its figure visually.
          <div
            key={stat.label}
            className="flex flex-col items-center px-4 py-2 text-center"
          >
            <dt className="text-ink-muted order-2 text-sm">{stat.label}</dt>
            <dd className="text-primary text-3xl font-bold tabular-nums">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
