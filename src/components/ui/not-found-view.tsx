import Link from "next/link";

import type { Locale } from "@/lib/locale";

import { buttonClassName } from "./button";
import { Container } from "./container";
import { Heading } from "./heading";
import { SITE_COPY } from "./site-copy";
import { localizedHref } from "@/lib/locale-path";

/**
 * The page a missing address lands on. Words come from `SITE_COPY`, so the
 * language follows the visitor's choice like the rest of the chrome; the
 * route file (`src/app/not-found.tsx`) only picks the locale.
 *
 * "404" is display type in `ink-muted`: large enough to recognise from across
 * a room, quiet enough not to compete with the heading and the two actions.
 * Forced `ltr` so the digits do not reorder inside an Arabic page.
 */
export function NotFoundView({ locale }: { locale: Locale }) {
  const copy = SITE_COPY[locale];
  const to = (path: string) => localizedHref(path, locale);

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="flex flex-1 flex-col justify-center py-16 sm:py-24">
        <p
          dir="ltr"
          aria-hidden="true"
          className="text-display text-ink-muted font-semibold tabular-nums"
        >
          404
        </p>
        <Heading level={1} size="h1" className="mt-4">
          {copy.notFoundTitle}
        </Heading>
        <p className="text-ink-muted mt-3 max-w-xl text-base leading-relaxed">
          {copy.notFoundBody}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={to("/schools")} className={buttonClassName("primary")}>
            {copy.findSchool}
          </Link>
          <Link href={to("/")} className={buttonClassName("secondary")}>
            {copy.goHome}
          </Link>
        </div>
      </Container>
    </main>
  );
}
