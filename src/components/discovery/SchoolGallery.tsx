"use client";

import { useState, type MouseEvent } from "react";

import { cn } from "@/lib/cn";
import { direction, type Locale } from "@/lib/locale";
import type { SchoolImage } from "@/server/services/school-search.types";

import { SCHOOL_COPY } from "./school-copy";
import { safeAssetUrl } from "./school-sections";

/**
 * The school's photographs: the chosen one large, the rest as a row of
 * thumbnails. Every picture is a 3:2 crop (`object-cover`) in a box with a
 * fixed aspect ratio, so nothing shifts as photos load, and every picture
 * keeps its real alt text and caption.
 *
 * A thumbnail is a real link to the full-size photo, so without JavaScript the
 * first photo is shown and each thumbnail opens its picture; with it, a click
 * (no modifier key) swaps the large photo instead.
 *
 * A plain `<img>`, not next/image: school photographs are third-party URLs on
 * hosts not known ahead of time, so there is nothing to configure the
 * optimiser with. They are `absolute inset-0` in an aspect-ratio box, which
 * keeps their intrinsic size from forcing a flex or grid ancestor wider than
 * a phone. Only the large photo loads eagerly.
 */
export function SchoolGallery({
  images,
  locale = "en",
}: {
  images: readonly SchoolImage[];
  locale?: Locale;
}) {
  const copy = SCHOOL_COPY[locale].gallery;
  const [index, setIndex] = useState(0);
  const current = images[index] ?? images[0];
  if (!current) return null;
  // Only an address safe to load is ever drawn: the component does not trust
  // its caller to have filtered (`galleryImages` does as well).
  const largeSrc = safeAssetUrl(current.url);

  const choose = (event: MouseEvent, position: number) => {
    // Let a new-tab or download click through; only a plain click swaps.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    if (event.button !== 0) return;
    event.preventDefault();
    setIndex(position);
  };

  return (
    <div dir={direction(locale)} lang={locale}>
      <figure>
        <div className="border-line bg-surface-sunken rounded-card relative aspect-[3/2] w-full overflow-hidden border">
          {largeSrc && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              // Keyed so a swap replaces the element and never shows the last
              // photo's pixels under the new alt text while it loads.
              key={current.id}
              src={largeSrc}
              alt={current.alt}
              width={1200}
              height={800}
              loading="eager"
              // The one image the page is waiting for.
              fetchPriority="high"
              decoding="async"
              data-gallery-large
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
        </div>
        {current.caption && (
          <figcaption className="text-ink-muted mt-2 text-sm">
            <bdi>{current.caption}</bdi>
          </figcaption>
        )}
      </figure>

      {images.length > 1 && (
        <ul
          aria-label={copy.thumbnails}
          className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5"
        >
          {images.map((image, position) => (
            <li key={image.id} className="min-w-0">
              {(() => {
                const label = copy.show(position + 1, images.length, image.alt);
                const frame = cn(
                  "rounded-control bg-surface-sunken relative block aspect-[3/2] w-full overflow-hidden border-2",
                  position === index ? "border-accent" : "border-transparent",
                );
                const thumbSrc = safeAssetUrl(image.url);
                const picture = thumbSrc && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumbSrc}
                    alt=""
                    width={300}
                    height={200}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                );
                const href = safeAssetUrl(image.url);
                // A link to the full-size photograph when its address is safe
                // to link; otherwise a plain button that only swaps the large
                // photograph.
                return href ? (
                  <a
                    href={href}
                    aria-label={label}
                    aria-current={position === index ? "true" : undefined}
                    onClick={(event) => choose(event, position)}
                    className={frame}
                  >
                    {picture}
                  </a>
                ) : (
                  <button
                    type="button"
                    aria-label={label}
                    aria-current={position === index ? "true" : undefined}
                    onClick={() => setIndex(position)}
                    className={cn(frame, "w-full")}
                  >
                    {picture}
                  </button>
                );
              })()}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
