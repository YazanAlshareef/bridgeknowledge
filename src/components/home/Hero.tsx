import { ContourPattern } from "@/components/ui/contour-pattern";
import { Container } from "@/components/ui/container";
import { Eyebrow } from "@/components/ui/heading";
import { MaskedHeading } from "@/components/visual/MaskedHeading";
import type { Locale } from "@/lib/locale";
import type { DestinationsResult } from "@/server/services/destinations.types";

import { HeroSearch } from "./HeroSearch";
import { HOME_COPY } from "./home-copy";

/**
 * The homepage's opening: an ink band, the one `h1`, and the search.
 *
 * The homepage's job is to start a school search, so the search is the first
 * thing after the headline, not a marketing panel beside it. The band is dark
 * in both colour modes, and inside it the focus ring is the light `band-accent`
 * by itself (`bg-band`); the search sits on a light panel that resets the ring
 * to the accent (`data-surface`).
 *
 * The backdrop is the static contour drawing that CityCard also uses: no
 * canvas, no script, no photograph. It is decorative (`aria-hidden`), placed
 * behind the content, and seeded by a fixed string so it never changes between
 * renders.
 *
 * "Study English abroad" stays in the English headline: end-to-end tests find
 * the page by it.
 */
export function Hero({
  locale,
  catalogue,
}: {
  locale: Locale;
  catalogue: DestinationsResult;
}) {
  const copy = HOME_COPY[locale];

  return (
    <section className="bg-band bg-grad-hero text-band-ink relative isolate overflow-hidden">
      {/* Decorative glows from the second accent and the accent (v2): faint, behind the words. */}
      <div
        aria-hidden="true"
        className="bg-accent-2/20 pointer-events-none absolute -end-24 -top-24 -z-10 hidden size-96 rounded-full blur-3xl md:block"
      />
      <div
        aria-hidden="true"
        className="bg-accent/25 pointer-events-none absolute -start-32 -bottom-40 -z-10 hidden size-96 rounded-full blur-3xl md:block"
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
        />
        <p className="text-band-muted mt-6 max-w-2xl text-lg leading-relaxed">
          {copy.lead}
        </p>

        <div className="mt-10 lg:mt-14">
          <HeroSearch locale={locale} catalogue={catalogue} />
        </div>
      </Container>
    </section>
  );
}
