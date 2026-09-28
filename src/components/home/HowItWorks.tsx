import { Reveal } from "@/components/visual/Reveal";
import type { Locale } from "@/lib/locale";
import { JOURNEY_STAGES } from "@/server/domain/enums";

import { HOME_COPY } from "./home-copy";
import { SectionHeading } from "./section-heading";

/**
 * The nine journey stages as a connected, numbered timeline — the "How we
 * work" timeline both reference sites use, but these are the stages the
 * application page genuinely tracks (`JOURNEY_STAGES`), not a marketing
 * summary of them.
 *
 * The connecting rule runs along the inline-start edge (`border-s`), so it
 * sits on the right in Arabic without any special casing. Copy is worded
 * against `docs/SECURITY.md`: the platform guides and records, it never
 * grants, approves or secures anything.
 */
export function HowItWorks({ locale }: { locale: Locale }) {
  const copy = HOME_COPY[locale];

  return (
    <section aria-labelledby="journey-heading">
      <SectionHeading
        id="journey-heading"
        title={copy.journeyTitle}
        lead={copy.journeyLead}
      />

      <ol className="mt-8 grid grid-cols-1 gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
        {JOURNEY_STAGES.map((stage, index) => (
          <li
            key={stage}
            className="border-border-subtle relative border-s ps-8 pb-7"
          >
            <Reveal delay={Math.min(index, 5) * 0.05}>
              <span
                aria-hidden="true"
                className="bg-primary-subtle text-primary border-surface absolute -start-4 top-0 flex h-8 w-8 items-center justify-center rounded-full border-4 text-xs font-bold tabular-nums"
              >
                {index + 1}
              </span>
              <span className="text-ink block font-semibold">
                {copy.stages[stage].label}
              </span>
              <span className="text-ink-muted mt-1 block text-sm leading-relaxed">
                {copy.stages[stage].detail}
              </span>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}
