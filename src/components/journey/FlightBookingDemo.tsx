"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

export interface FlightBookingDemoProps {
  destinationCity: string;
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
  priceLabel: string;
}

const ORIGINS = [
  "Riyadh (RUH)",
  "Jeddah (JED)",
  "Dubai (DXB)",
  "Kuwait City (KWI)",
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
      priceLabel: `~ SAR ${price.toLocaleString("en-US")}`,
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
  intendedStartDate,
  onConfirm,
  pending,
}: FlightBookingDemoProps) {
  const [origin, setOrigin] = useState(ORIGINS[0]);
  const [selected, setSelected] = useState<DemoFlight | null>(null);

  const flights = useMemo(
    () => buildFlights(destinationCity, origin),
    [destinationCity, origin],
  );

  return (
    <div className="space-y-4">
      <p className="border-warning/30 bg-warning/10 text-ink rounded-token border px-3 py-2 text-sm">
        <strong className="font-semibold">Simulated flight search.</strong> No
        airline is connected. These routes, times and prices are illustrative
        only — book your real flight with an airline or travel agent, then
        record it here.
      </p>

      <div>
        <label
          htmlFor="flight-origin"
          className="text-ink mb-1 block text-sm font-medium"
        >
          Flying from
        </label>
        <select
          id="flight-origin"
          value={origin}
          onChange={(event) => {
            setOrigin(event.target.value);
            setSelected(null);
          }}
          className="border-border-subtle bg-surface text-ink focus:border-primary rounded-token w-full border px-3 py-2 text-sm focus:outline-none sm:w-64"
        >
          {ORIGINS.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
        {intendedStartDate && (
          <p className="text-ink-muted mt-1 text-sm">
            Showing routes to arrive ahead of your course start on{" "}
            {new Date(intendedStartDate).toLocaleDateString("en-US", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            .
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
                  <span className="text-ink text-sm font-semibold tabular-nums">
                    {flight.priceLabel}
                  </span>
                </div>
                <p className="text-ink-muted mt-1 text-sm tabular-nums">
                  {flight.origin} → {destinationCity} · {flight.departTime}–
                  {flight.arriveTime} ·{" "}
                  {flight.stops === 0 ? "Direct" : "1 stop"}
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
        {pending ? "Saving…" : "Confirm this flight (demo)"}
      </Button>
    </div>
  );
}
