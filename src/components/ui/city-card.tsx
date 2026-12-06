import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { cityPhoto } from "@/lib/city-photos";
import type { Locale } from "@/lib/locale";

import { ContourPattern } from "./contour-pattern";

export { contourPaths } from "./contour-pattern";

const COPY: Record<
  Locale,
  {
    illustration: string;
    label: (city: string, country: string) => string;
    photoLabel: (city: string, country: string, alt: string) => string;
    credit: (author: string, licence: string) => ReactNode;
  }
> = {
  en: {
    illustration: "Illustration",
    label: (city, country) => `Illustration: ${city}, ${country}`,
    photoLabel: (city, country, alt) => `Photo: ${city}, ${country}. ${alt}`,
    credit: (author, licence) => `Photo of the city by ${author}, ${licence}`,
  },
  ar: {
    illustration: "رسم توضيحي",
    label: (city, country) => `رسم توضيحي: ${city}، ${country}`,
    photoLabel: (city, country, alt) => `صورة: ${city}، ${country}. ${alt}`,
    // The author and licence are names, kept in Latin letters. <bdi> isolates
    // each, so the Arabic comma between them stays on its own side; the
    // licence is one unit and never breaks across lines.
    credit: (author, licence) => (
      <>
        صورة للمدينة: <bdi lang="en">{author}</bdi>،{" "}
        <bdi lang="en" className="whitespace-nowrap">
          {licence}
        </bdi>
      </>
    ),
  },
};

/** The colour of a tile (v2): one of three dark gradients, fixed by the seed so a city never changes colour. */
const TILE_GRADIENTS = ["bg-grad-tile-1", "bg-grad-tile-2", "bg-grad-tile-3"];
function tileIndex(seed: string): number {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % TILE_GRADIENTS.length;
}

/**
 * `card` is for a card in a list: a 21:9 strip above the details on a phone
 * and a 4:3 tile beside them from `md`, at tile type size. One element, so the
 * drawing is in the page once, not once per breakpoint.
 */
export type CityCardVariant = "tile" | "banner" | "card";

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
  const photo = cityPhoto(seed);
  return (
    <div
      role="img"
      aria-label={
        photo
          ? copy.photoLabel(cityName, countryName, photo.alt[locale])
          : copy.label(cityName, countryName)
      }
      data-band
      className={cn(
        "bg-band border-band-line rounded-card shadow-card relative isolate grid w-full grid-cols-[minmax(0,1fr)] overflow-hidden border",
        TILE_GRADIENTS[tileIndex(seed)],
        className,
      )}
    >
      {photo ? (
        // Decorative: the role="img" box carries the description. Lazy, because a
        // list of cards is mostly below the fold.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo.file}
          width={photo.width}
          height={photo.height}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="bk-zoom absolute inset-0 -z-10 size-full object-cover"
        />
      ) : (
        <ContourPattern
          seed={seed}
          variant={variant === "card" ? "banner" : variant}
        />
      )}
      {/* The shape, as an empty box in the same grid cell as the text: the
          cell is as tall as the taller of the two, so the tile is at least
          4:3 (or 21:9) and GROWS when a long or Arabic name wraps. An
          `overflow-hidden` box with `aspect-ratio` alone never grows, and
          clipped the name off its top edge. */}
      <div
        aria-hidden="true"
        className={cn(
          "col-start-1 row-start-1",
          variant === "tile" && "aspect-[4/3]",
          variant === "banner" && "aspect-[21/9]",
          variant === "card" && "aspect-[21/9] md:aspect-[4/3]",
        )}
      />
      {/* A scrim of the band colour behind the words: a contour line that crosses
          the small "Illustration" label took it below 4.5:1 in dark mode. */}
      <div
        className={cn(
          "from-band col-start-1 row-start-1 min-w-0 self-end bg-linear-to-t from-70% to-transparent p-4",
          variant !== "card" && "sm:p-6",
        )}
      >
        <p
          className={cn(
            "text-band-ink font-semibold text-balance break-words rtl:tracking-normal",
            variant === "banner"
              ? "text-display"
              : // The "card" tile is only 16rem wide beside a school card: at the
                // larger size "Southampton" did not fit and broke mid-word.
                variant === "card"
                ? "text-h3"
                : "text-h3 sm:text-h2",
          )}
        >
          {cityName}
        </p>
        <div className="text-band-muted mt-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <p className="min-w-0 break-words">{countryName}</p>
          <p className="text-xs">
            {photo
              ? copy.credit(photo.author, photo.licence)
              : copy.illustration}
          </p>
        </div>
      </div>
    </div>
  );
}
