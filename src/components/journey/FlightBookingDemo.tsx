"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { FIELD_CLASS } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import { intlLocale, type Locale } from "@/lib/locale";

import { JOURNEY_COPY } from "./journey-copy";

export interface FlightBookingDemoProps {
  /** English city name, used in the stored summary (an audit record). */
  destinationCity: string;
  /** The city as the reader sees it, in their language. */
  destinationCityLocal?: string;
  locale?: Locale;
  intendedStartDate: string | null;
  /** Called with a one-line summary of the chosen flight to persist. */
  onConfirm: (summary: string) => Promise<void>;
  pending: boolean;
}

interface DemoFlight {
  airline: string;
  flightNumber: string;
  origin: string;
  departTime: string;
  arriveTime: string;
  stops: 0 | 1;
  /** Riyals, whole units. Illustrative only, like everything here. */
  price: number;
}

/** `value` is what is stored; `ar` is only what an Arabic reader sees. */
const ORIGINS = [
  { value: "Riyadh (RUH)", ar: "الرياض (RUH)" },
  { value: "Jeddah (JED)", ar: "جدة (JED)" },
  { value: "Dubai (DXB)", ar: "دبي (DXB)" },
  { value: "Kuwait City (KWI)", ar: "مدينة الكويت (KWI)" },
];

const AIRLINES = [
  { name: "Gulf Bridge Air", code: "GX" },
  { name: "Meridian Skyways", code: "MS" },
  { name: "Northline Airways", code: "NL" },
];

/**
 * Deterministic from the destination city, so the same city always shows the
 * same options — useful in a screenshot or a demo, and it means this needs
 * no server call and no invented database table.
 */
function seedFrom(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function buildFlights(destinationCity: string, origin: string): DemoFlight[] {
  const seed = seedFrom(destinationCity + origin);
  const basePrice = 1400 + (seed % 900);

  return AIRLINES.map((airline, index) => {
    const depart = 6 + ((seed + index * 7) % 14);
    const durationHours = 5 + ((seed + index * 3) % 8);
    const stops: 0 | 1 = (seed + index) % 3 === 0 ? 0 : 1;
    const price = basePrice + index * 180 - (stops === 0 ? 0 : 220);

    return {
      airline: airline.name,
      flightNumber: `${airline.code}${100 + ((seed + index * 13) % 800)}`,
      origin,
      departTime: `${String(depart).padStart(2, "0")}:00`,
      arriveTime: `${String((depart + durationHours) % 24).padStart(2, "0")}:${
        (seed + index) % 2 === 0 ? "15" : "45"
      }`,
      stops,
      price,
    };
  });
}

/**
 * A flight search and selection flow, entirely simulated.
 *
 * No airline is integrated, no fare is real, and no booking is made anywhere
 * but this application's own record. Every surface says so, because a
 * plausible-looking price next to a real school and a real application date
 * is exactly the kind of thing a family could mistake for a quote.
 */
export function FlightBookingDemo({
  destinationCity,
  destinationCityLocal = destinationCity,
  locale = "en",
  intendedStartDate,
  onConfirm,
  pending,
}: FlightBookingDemoProps) {
  const copy = JOURNEY_COPY[locale];
  const isAr = locale === "ar";
  const [origin, setOrigin] = useState(ORIGINS[0].value);
  const [selected, setSelected] = useState<DemoFlight | null>(null);

  const flights = useMemo(
    () => buildFlights(destinationCity, origin),
    [destinationCity, origin],
  );

  return (
    <div className="space-y-4">
      <p className="border-warning/30 bg-warning/10 text-ink rounded-token border px-3 py-2 text-sm">
        <strong className="font-semibold">{copy.flightWarningTitle}</strong>{" "}
        {copy.flightWarning}
      </p>

      <div>
        <label
          htmlFor="flight-origin"
          className="text-ink mb-1 block text-sm font-medium"
        >
          {copy.flyingFrom}
        </label>
        <select
          id="flight-origin"
          value={origin}
          onChange={(event) => {
            setOrigin(event.target.value);
            setSelected(null);
          }}
          className={cn(FIELD_CLASS, "sm:w-64")}
        >
          {ORIGINS.map((city) => (
            <option key={city.value} value={city.value}>
              {isAr ? city.ar : city.value}
            </option>
          ))}
        </select>
        {intendedStartDate && (
          <p className="text-ink-muted mt-1 text-sm">
            {copy.courseStarts(
              // A calendar date (YYYY-MM-DD), which JavaScript parses as UTC
              // midnight. Formatted in UTC too, or a reader west of UTC sees
              // the day before (and the server and browser disagree).
              new Date(intendedStartDate).toLocaleDateString(
                intlLocale(locale),
                {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                },
              ),
            )}
          </p>
        )}
      </div>

      <ul className="space-y-2">
        {flights.map((flight) => {
          const isSelected =
            selected?.flightNumber === flight.flightNumber &&
            selected.origin === flight.origin;

          return (
            <li key={flight.flightNumber}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelected(flight)}
                className={`rounded-token w-full border p-3 text-start transition-colors ${
                  isSelected
                    ? "border-primary bg-primary-subtle"
                    : "border-border-subtle bg-surface hover:bg-surface-muted"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-ink font-medium">
                    {flight.airline}{" "}
                    <span className="text-ink-muted font-normal">
                      {flight.flightNumber}
                    </span>
                  </span>
                  {/* "Illustrative" in words beside the figure, so a
                      screenshot of one row still says it is not a fare. */}
                  <span className="text-ink text-sm font-semibold tabular-nums">
                    ~ {formatMoney(flight.price * 100, "SAR", locale)}{" "}
                    <span className="text-ink-muted text-xs font-normal">
                      ({copy.illustrativePrice})
                    </span>
                  </span>
                </div>
                <p className="text-ink-muted mt-1 text-sm tabular-nums">
                  {/* The route reads origin-then-destination in both
                      languages, so the arrow follows the text direction. */}
                  {isAr
                    ? (ORIGINS.find((o) => o.value === flight.origin)?.ar ??
                      flight.origin)
                    : flight.origin}{" "}
                  <span
                    aria-hidden="true"
                    className="inline-block rtl:rotate-180"
                  >
                    →
                  </span>{" "}
                  {destinationCityLocal} ·{" "}
                  <bdi>
                    {flight.departTime}–{flight.arriveTime}
                  </bdi>{" "}
                  · {flight.stops === 0 ? copy.direct : copy.oneStop}
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      <Button
        disabled={!selected || pending}
        onClick={() =>
          selected &&
          onConfirm(
            `${selected.airline} ${selected.flightNumber}, ${selected.origin} → ${destinationCity}, ${selected.departTime}–${selected.arriveTime} (${selected.stops === 0 ? "direct" : "1 stop"}) — simulated, no real booking made.`,
          )
        }
      >
        {pending ? copy.saving : copy.confirmFlight}
      </Button>
    </div>
  );
}
