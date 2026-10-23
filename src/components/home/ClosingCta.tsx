import Link from "next/link";

import { buttonClassName } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import type { Locale } from "@/lib/locale";

import { HOME_COPY } from "./home-copy";
import { localizedHref } from "@/lib/locale-path";

/**
 * The closing call to action, on paper: the footer that follows is an ink
 * band, and a second ink band right above it would read as one long block.
 *
 * One primary action (create an account) and one quiet alternative (browse),
 * which is what "one accent action per screen" asks for. The buttons come from
 * `buttonClassName`, because a link that navigates must not wrap a `<button>`.
 */
export function ClosingCta({ locale }: { locale: Locale }) {
  const copy = HOME_COPY[locale];
  const to = (path: string) => localizedHref(path, locale);

  return (
    <section aria-labelledby="cta-heading">
      <Container className="py-16 sm:py-24">
        <div className="border-line border-t pt-12">
          <Heading
            level={2}
            size="h1"
            id="cta-heading"
            className="text-ink max-w-xl"
          >
            {copy.ctaTitle}
          </Heading>
          <p className="text-ink-muted mt-4 max-w-xl text-base leading-relaxed">
            {copy.ctaLead}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={to("/register")}
              className={buttonClassName("primary", undefined, "lg")}
            >
              {copy.ctaPrimary}
            </Link>
            <Link
              href={to("/schools")}
              className={buttonClassName("secondary", undefined, "lg")}
            >
              {copy.ctaSecondary}
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
