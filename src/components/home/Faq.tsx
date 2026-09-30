import { Accordion } from "@/components/ui/accordion";
import { Container } from "@/components/ui/container";
import type { Locale } from "@/lib/locale";

import { HOME_COPY } from "./home-copy";
import { SectionHeading } from "./section-heading";

/**
 * Questions families actually ask, answered truthfully.
 *
 * D-0030 keeps an FAQ off the homepage and puts it on `/how-it-works`; that
 * page arrives in W7, and until it does this stays here (the W3 brief). When
 * W7 lands, move this whole component, not a copy of it.
 *
 * The shared Accordion is native `<details>`: keyboard-operable, announced
 * correctly by screen readers, and fully usable with JavaScript off. It is
 * given no `name`, so several rows can be open at once, which is the right
 * behaviour for a reference list (a reader comparing two answers should not
 * have one snap shut).
 */
export function Faq({ locale }: { locale: Locale }) {
  const copy = HOME_COPY[locale];

  return (
    <section aria-labelledby="faq-heading" className="bg-surface-sunken">
      <Container className="grid gap-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="min-w-0">
          <SectionHeading id="faq-heading" title={copy.faqTitle} />
        </div>

        <Accordion
          className="min-w-0"
          items={copy.faq.map((item) => ({
            title: item.q,
            content: (
              <span className="block max-w-prose text-base leading-relaxed">
                {item.a}
              </span>
            ),
          }))}
        />
      </Container>
    </section>
  );
}
