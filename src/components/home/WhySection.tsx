import { Container } from "@/components/ui/container";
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
    <section>
      <Container className="grid gap-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="min-w-0">
          <SectionHeading id="why-heading" title={copy.whyTitle} />
        </div>

        <ol className="border-line min-w-0 border-t">
          {copy.why.map((point, index) => (
            <li key={point.title} className="border-line border-b py-6">
              <div className="flex gap-6">
                <span
                  aria-hidden="true"
                  className="bg-accent-subtle text-accent grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums"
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
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
