import { Container } from "@/components/ui/container";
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
 * Deliberately NOT four boxed cards with icons: `bridge-design` section 6
 * calls that shape furniture. A numbered list ruled with hairlines reads as
 * content, and the numerals are the only ornament.
 */
export function WhySection({ locale }: { locale: Locale }) {
  const copy = HOME_COPY[locale];

  return (
    <section aria-labelledby="why-heading">
      <Container className="grid gap-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="min-w-0">
          <SectionHeading id="why-heading" title={copy.whyTitle} />
        </div>

        <ol className="border-line min-w-0 border-t">
          {copy.why.map((point, index) => (
            <li key={point.title} className="border-line border-b py-6">
              <Reveal delay={Math.min(index, 5) * 0.05} className="flex gap-6">
                <span
                  aria-hidden="true"
                  className="text-ink-muted w-8 shrink-0 text-sm font-medium tabular-nums"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">
                  <span className="text-h3 text-ink block font-semibold rtl:tracking-normal">
                    {point.title}
                  </span>
                  <span className="text-ink-muted mt-2 block max-w-xl text-base leading-relaxed">
                    {point.body}
                  </span>
                </span>
              </Reveal>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
