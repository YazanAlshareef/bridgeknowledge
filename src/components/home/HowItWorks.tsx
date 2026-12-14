import Link from "next/link";

import { Container } from "@/components/ui/container";
import type { Locale } from "@/lib/locale";
import { JOURNEY_STAGES } from "@/server/domain/enums";

import { JourneyBackdrop } from "./JourneyBackdrop";
import { HOME_COPY } from "./home-copy";
import { SectionHeading } from "./section-heading";

/**
 * The nine journey stages on an ink band: a numbered index (01 to 09) hung
 * from a hairline that runs the length of each row, so the stages read as one
 * path rather than nine boxes.
 *
 * These are the stages the application page genuinely tracks
 * (`JOURNEY_STAGES`), not a marketing summary of them. The copy is worded
 * against `docs/SECURITY.md`: the platform guides and records, it never
 * grants, approves or secures anything.
 *
 * The connector is a rail on the inline-start edge on a phone and a rule along
 * the top from `sm` up. Both are logical (`border-s`, `start-*`), so they sit
 * on the right in Arabic with no special case. The band uses `bg-band`, which
 * switches the focus ring to the light band colour by itself.
 */
export function HowItWorks({ locale }: { locale: Locale }) {
  const copy = HOME_COPY[locale];

  return (
    <section
      aria-labelledby="journey-heading"
      className="bg-band text-band-ink relative isolate overflow-hidden"
    >
      <JourneyBackdrop />
      <Container className="py-16 sm:py-24">
        <SectionHeading
          id="journey-heading"
          tone="band"
          title={copy.journeyTitle}
          lead={copy.journeyLead}
        />

        <ol className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {JOURNEY_STAGES.map((stage, index) => (
            <li
              key={stage}
              className="bk-draw border-band-muted/40 before:bg-band-accent relative border-s ps-8 pb-10 before:absolute before:-start-1 before:top-0 before:size-2 before:rounded-full sm:border-s-0 sm:border-t sm:ps-0 sm:pe-8 sm:pt-6 sm:before:start-0 sm:before:-top-1"
            >
              <span
                aria-hidden="true"
                className="bg-accent-2 text-accent-2-ink text-eyebrow grid size-8 place-items-center rounded-full font-semibold tabular-nums"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="text-h3 text-band-ink mt-2 block font-semibold rtl:tracking-normal">
                {copy.stages[stage].label}
              </span>
              <span className="text-band-muted mt-2 block max-w-xs text-sm leading-relaxed">
                {copy.stages[stage].detail}
              </span>
            </li>
          ))}
        </ol>

        <p className="text-band-muted mt-10 text-sm leading-relaxed">
          <Link
            href="/photo-credits"
            className="hover:text-band-ink inline-block py-1.5 underline underline-offset-4"
          >
            {copy.backdropCredit}
          </Link>
        </p>
      </Container>
    </section>
  );
}
