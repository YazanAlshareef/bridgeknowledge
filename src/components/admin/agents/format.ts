import type { Locale } from "@/lib/locale";

/**
 * Dates and numbers for the Control Room.
 *
 * Every time is shown in UTC and says so: an administrator comparing an agent's
 * log with another system must not have to guess a time zone. Digits are Latin
 * in Arabic too, as elsewhere in the product.
 */
export function makeFormat(locale: Locale) {
  const tag = locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB";
  const common = { timeZone: "UTC", hourCycle: "h23" } as const;
  const dateTime = new Intl.DateTimeFormat(tag, {
    ...common,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const dateTimeSeconds = new Intl.DateTimeFormat(tag, {
    ...common,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const number = new Intl.NumberFormat(tag);
  const cost = new Intl.NumberFormat(tag, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  });

  return {
    /** `9 Oct 2026, 13:46 UTC` */
    dateTime: (value: Date) => `${dateTime.format(value)} UTC`,
    /** With seconds, for a timeline. */
    dateTimeSeconds: (value: Date) => `${dateTimeSeconds.format(value)} UTC`,
    number: (value: number) => number.format(value),
    /** Stored as millionths of a dollar; shown as dollars, never summed or compared across currencies. */
    microUsd: (value: number) => cost.format(value / 1_000_000),
  };
}

export type Format = ReturnType<typeof makeFormat>;
