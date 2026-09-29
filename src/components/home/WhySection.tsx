import { Reveal } from "@/components/visual/Reveal";
import type { Locale } from "@/lib/locale";

import { HOME_COPY } from "./home-copy";
import { SectionHeading } from "./section-heading";

/**
 * What the platform does differently, stated as things the code actually
 * does. Both reference sites fill this slot with statistics ("98% recommend",
 * "60 years") this product cannot claim; these four points are instead
 * checkable against the features themselves.
 *
 * Deliberately NOT four boxed cards with icons — `bridge-design` §6 calls
 * that shape furniture. A numbered two-column list reads as content.
 */
export function WhySection({ locale }: { locale: Locale }) {
  const copy = HOME_COPY[locale];

  return (
    <section aria-labelledby="why-heading">
      <SectionHeading id="why-heading" title={copy.whyTitle} />

      <ol className="mt-8 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2">
        {copy.why.map((point, index) => (
          <li key={point.title}>
            <Reveal delay={Math.min(index, 5) * 0.05} className="flex gap-4">
              <span
                aria-hidden="true"
                className="text-accent shrink-0 text-2xl leading-none font-bold tabular-nums"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0">
                <span className="text-ink block text-lg font-semibold">
                  {point.title}
                </span>
                <span className="text-ink-muted mt-1.5 block text-sm leading-relaxed">
                  {point.body}
                </span>
              </span>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}
