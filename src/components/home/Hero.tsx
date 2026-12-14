import { getImageProps } from "next/image";
import Link from "next/link";
import { preload } from "react-dom";

import { Container } from "@/components/ui/container";
import { ContourPattern } from "@/components/ui/contour-pattern";
import { Eyebrow } from "@/components/ui/heading";
import { MaskedHeading } from "@/components/visual/MaskedHeading";
import { HERO_PHOTO } from "@/lib/hero-photo";
import type { Locale } from "@/lib/locale";
import type { DestinationsResult } from "@/server/services/destinations.types";

import { HeroSearch } from "./HeroSearch";
import { HOME_COPY } from "./home-copy";

/**
 * The homepage's opening: a photograph under an ink tint, the one `h1`, and
 * the search.
 *
 * The homepage's job is to start a school search, so the search is the first
 * thing after the headline, not a marketing panel beside it. The band is dark
 * in both colour modes, and inside it the focus ring is the light `band-accent`
 * by itself (`bg-band`); the search sits on a light panel that resets the ring
 * to the accent (`data-surface`).
 *
 * The backdrop is a real photograph (D-0070, `src/lib/hero-photo.ts`) under a
 * `hero-scrim` tint. The tint's opacity is justified by
 * `tests/unit/hero-photo.test.tsx`, which measures band text over the
 * brightest possible photo pixel. The photograph is described (`alt`),
 * labelled on its face and credited with a link to the photo credits page.
 * `fill` means it takes no layout of its own, so it cannot shift the page, and
 * it is preloaded because it is the largest paint. `bg-band`
 * stays underneath as the colour shown while it loads.
 *
 * "Study English abroad" stays in the English headline: end-to-end tests find
 * the page by it.
 */

/**
 * The word the headline underlines (D-0080): "guessing" in English, "فاهم" in
 * Arabic. Both are the fifth word, so one index serves both languages.
 */
const ACCENT_WORD = 4;

/** Serve the two files we made rather than the image optimiser's: the smallest that is wide enough. */
function heroLoader({ width }: { width: number }): string {
  const { files } = HERO_PHOTO;
  return (files.find((f) => f.width >= width) ?? files[files.length - 1]).file;
}

export function Hero({
  locale,
  catalogue,
}: {
  locale: Locale;
  catalogue: DestinationsResult;
}) {
  const copy = HOME_COPY[locale];
  const photo = HERO_PHOTO;
  const { props: image } = getImageProps({
    src: photo.files[photo.files.length - 1].file,
    alt: photo.alt[locale],
    fill: true,
    sizes: "100vw",
    loader: heroLoader,
    fetchPriority: "high",
    loading: "eager",
    className: "-z-10 object-cover",
  });
  // The <img> is eager and high priority; this is the early hint that lets the
  // browser start the fetch before it has parsed the markup.
  preload(image.src, {
    as: "image",
    imageSrcSet: image.srcSet,
    imageSizes: image.sizes,
    fetchPriority: "high",
  });

  return (
    <section className="bg-band text-band-ink bk-grain relative isolate overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element -- the optimiser is bypassed on purpose (heroLoader) */}
      <img {...image} alt={image.alt} />
      <div
        aria-hidden="true"
        className="bg-hero-scrim pointer-events-none absolute inset-0 -z-10 opacity-80"
      />
      <ContourPattern
        seed="bridge-knowledge-hero"
        variant="hero"
        className="bk-drift"
      />
      <Container className="py-14 sm:py-20 lg:py-24">
        <Eyebrow tone="band">{copy.eyebrow}</Eyebrow>
        <MaskedHeading
          level={1}
          size="display"
          className="mt-4 max-w-4xl"
          text={copy.title}
          accentWord={ACCENT_WORD}
        />
        <p className="text-band-muted mt-6 max-w-2xl text-lg leading-relaxed">
          {copy.lead}
        </p>

        <div className="mt-10 lg:mt-14">
          <HeroSearch locale={locale} catalogue={catalogue} />
        </div>

        <p className="text-band-muted mt-8 text-xs leading-relaxed">
          <span>{photo.label[locale]}</span>
          <span aria-hidden="true"> · </span>
          <Link
            href="/photo-credits"
            className="hover:text-band-ink underline underline-offset-4"
          >
            {locale === "ar" ? (
              <>
                {"الصورة: "}
                <bdi>{photo.author}</bdi>
                {" ("}
                <bdi>{photo.licence}</bdi>
                {")"}
              </>
            ) : (
              `Photo: ${photo.author} (${photo.licence})`
            )}
          </Link>
        </p>
      </Container>
    </section>
  );
}
