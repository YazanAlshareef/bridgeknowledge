"use client";

import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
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
      {/* Said three ways so no screenshot of a part of this can pass for a
          booking: the Demo badge, this warning, and "Illustrative" beside
          every figure. */}
      <div className="border-warning bg-warning-subtle rounded-control flex gap-3 border p-3">
        <Icon name="alert-triangle" size={20} className="text-warning mt-0.5" />
        <div className="min-w-0 space-y-2">
          <Badge tone="warning">{copy.demoBadge}</Badge>
          <p className="text-ink text-sm">
            <strong className="font-semibold">{copy.flightWarningTitle}</strong>{" "}
            {copy.flightWarning}
          </p>
        </div>
      </div>

      <div>
        <Select
          id="flight-origin"
          label={copy.flyingFrom}
          value={origin}
          onChange={(event) => {
            setOrigin(event.target.value);
            setSelected(null);
          }}
          wrapperClassName="sm:max-w-xs"
        >
          {ORIGINS.map((city) => (
            <option key={city.value} value={city.value}>
              {isAr ? city.ar : city.value}
            </option>
          ))}
        </Select>
        {intendedStartDate && (
          <p className="text-ink-muted mt-2 text-sm">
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
                className={cn(
                  "rounded-control w-full border p-3 text-start",
                  // Only choosing eases (selection, D-0043); hover is at once,
                  // so the transition sits on the selected state alone.
                  isSelected
                    ? "border-accent bg-accent-subtle ease-standard transition-colors duration-120"
                    : "border-line bg-surface hover:bg-surface-sunken",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-ink flex items-center gap-2 font-medium">
                    {isSelected && (
                      <Icon name="check" size={16} className="text-accent" />
                    )}
                    <span>
                      {flight.airline}{" "}
                      <span className="text-ink-muted font-normal">
                        {flight.flightNumber}
                      </span>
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
                  <Icon
                    name="arrow-right"
                    size={14}
                    className="inline-block align-text-bottom"
                  />{" "}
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
            `${selected.airline} ${selected.flightNumber}, ${selected.origin} → ${destinationCity}, ${selected.departTime}–${selected.arriveTime} (${selected.stops === 0 ? "direct" : "1 stop"}). Simulated, no real booking made.`,
          )
        }
      >
        {pending ? copy.saving : copy.confirmFlight}
      </Button>
    </div>
  );
}
