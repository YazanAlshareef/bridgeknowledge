import type { Locale } from "@/lib/locale";

import { HOME_COPY } from "./home-copy";
import { SectionHeading } from "./section-heading";

/**
 * Questions families actually ask, answered truthfully — the accordion both
 * reference sites end with.
 *
 * Native `<details>`: keyboard-operable, announced correctly by screen
 * readers, and fully usable with JavaScript off. Several can be open at
 * once, which is the right behaviour for a reference list (a reader
 * comparing two answers should not have one snap shut).
 */
export function Faq({ locale }: { locale: Locale }) {
  const copy = HOME_COPY[locale];

  return (
    <section aria-labelledby="faq-heading">
      <SectionHeading id="faq-heading" title={copy.faqTitle} />

      <div className="border-border-subtle divide-border-subtle mt-6 max-w-3xl divide-y border-y">
        {copy.faq.map((item) => (
          <details key={item.q} className="group">
            <summary className="text-ink hover:text-primary flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
              {item.q}
              <span
                aria-hidden="true"
                className="text-primary shrink-0 text-xl leading-none transition-transform group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="text-ink-muted pb-5 text-base leading-relaxed">
              {item.a}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
