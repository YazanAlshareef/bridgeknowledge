import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { ContourPattern } from "./contour-pattern";

export { contourPaths } from "./contour-pattern";

const COPY: Record<
  Locale,
  { illustration: string; label: (city: string, country: string) => string }
> = {
  en: {
    illustration: "Illustration",
    label: (city, country) => `Illustration: ${city}, ${country}`,
  },
  ar: {
    illustration: "رسم توضيحي",
    label: (city, country) => `رسم توضيحي: ${city}، ${country}`,
  },
};

export type CityCardVariant = "tile" | "banner";

/**
 * A generated placeholder for a city, until there are real photographs
 * (D-0030): an ink block, the city name, and a contour pattern drawn from
 * `seed` (use the city's slug, so a city always looks the same). It is
 * labelled "Illustration" on its face so nobody mistakes it for a photo, and
 * it says so to assistive technology too. No raster image is involved.
 *
 * The whole card is one `role="img"`: its text is part of the image, and the
 * `aria-label` carries the same words. The pattern mirrors in RTL so the name
 * stays clear of the busy side.
 *
 * Server-safe. Give it a width; the height follows the aspect ratio.
 */
export function CityCard({
  cityName,
  countryName,
  locale,
  variant = "tile",
  seed,
  className,
}: {
  cityName: string;
  countryName: string;
  locale: Locale;
  variant?: CityCardVariant;
  seed: string;
  className?: string;
}) {
  const copy = COPY[locale];
  return (
    <div
      role="img"
      aria-label={copy.label(cityName, countryName)}
      data-band
      className={cn(
        "bg-band border-band-line rounded-card relative isolate w-full overflow-hidden border",
        variant === "tile" ? "aspect-[4/3]" : "aspect-[21/9]",
        className,
      )}
    >
      <ContourPattern seed={seed} variant={variant} />
      <div className="flex h-full items-end justify-between gap-3 p-4 sm:p-6">
        <div className="min-w-0">
          <p
            className={cn(
              "text-band-ink font-semibold text-balance rtl:tracking-normal",
              variant === "banner" ? "text-display" : "text-h2",
            )}
          >
            {cityName}
          </p>
          <p className="text-band-muted mt-1 text-sm">{countryName}</p>
        </div>
        <p className="text-band-muted shrink-0 text-xs">{copy.illustration}</p>
      </div>
    </div>
  );
}
