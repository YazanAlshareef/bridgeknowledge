import { ClosingCta } from "@/components/home/ClosingCta";
import { SectionHeading } from "@/components/home/section-heading";
import { JOURNEY_STAGE_COPY } from "@/components/journey/journey-stage-copy";
import { Container } from "@/components/ui/container";
import { ContourPattern } from "@/components/ui/contour-pattern";
import { Eyebrow, Heading } from "@/components/ui/heading";
import { MaskedHeading } from "@/components/visual/MaskedHeading";
import { Icon } from "@/components/ui/icon";
import type { Locale } from "@/lib/locale";
import { AGENCY_SIGN_IN_ENABLED } from "@/server/domain/agency-access";
import { JOURNEY_STAGES } from "@/server/domain/enums";

import { Faq } from "./Faq";
import { JourneySteps } from "./JourneySteps";
import { JOURNEY_STEPS_COPY } from "./journey-steps-copy";
import { HOW_IT_WORKS_COPY } from "./how-it-works-copy";

/**
 * The sections of `/how-it-works`, top to bottom: an ink hero, the stages of
 * an application, what the platform does and does not do, how parents and
 * agents are linked, the FAQ, and the same closing call to action the
 * homepage ends on.
 *
 * Server-rendered and static: no data is read, no script is needed, and the
 * FAQ is native `<details>`. Bands alternate (ink, paper, sunken, paper,
 * sunken, paper, then the footer's ink).
 *
 * Every sentence is checked against the code it describes; see
 * `how-it-works-copy.ts`. The stage list is the shared
 * `JOURNEY_STAGE_COPY`, the same words the homepage band uses, in the order
 * of `JOURNEY_STAGES`.
 */
export function HowItWorksView({ locale }: { locale: Locale }) {
  const copy = HOW_IT_WORKS_COPY[locale];
  const stages = JOURNEY_STAGE_COPY[locale];

  return (
    <>
      <section
        aria-labelledby="hiw-title"
        className="bg-band text-band-ink border-band-line relative isolate overflow-hidden border-b"
      >
        <ContourPattern
          seed="how-it-works"
          variant="hero"
          className="bk-drift"
        />
        <Container className="py-12 sm:py-16">
          <Eyebrow tone="band">{copy.eyebrow}</Eyebrow>
          <MaskedHeading
            level={1}
            size="h1"
            id="hiw-title"
            className="mt-3 max-w-3xl"
            text={copy.title}
          />
          <p className="text-band-ink/85 mt-5 max-w-2xl text-lg leading-relaxed">
            {copy.lead}
          </p>
        </Container>
      </section>

      <section aria-labelledby="hiw-steps">
        <Container className="py-16 sm:py-20">
          <SectionHeading
            id="hiw-steps"
            title={JOURNEY_STEPS_COPY[locale].title}
            lead={JOURNEY_STEPS_COPY[locale].lead}
          />
          <div className="mt-10">
            <JourneySteps locale={locale} />
          </div>
        </Container>
      </section>

      <section aria-labelledby="hiw-journey" className="bg-surface-sunken">
        <Container className="grid gap-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div className="min-w-0">
            <SectionHeading
              id="hiw-journey"
              title={copy.journeyTitle}
              lead={copy.journeyLead}
            />
          </div>

          <ol className="border-line min-w-0 border-t">
            {JOURNEY_STAGES.map((stage, index) => (
              <li key={stage} className="border-line flex gap-6 border-b py-5">
                <span
                  aria-hidden="true"
                  className="text-ink-muted w-8 shrink-0 text-sm font-medium tabular-nums"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">
                  <span className="text-h3 text-ink block font-semibold rtl:tracking-normal">
                    {stages[stage].label}
                  </span>
                  <span className="text-ink-muted mt-1 block max-w-xl text-base leading-relaxed">
                    {stages[stage].detail}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section aria-labelledby="hiw-does" className="bg-surface-sunken">
        <Container className="py-16 sm:py-24">
          <SectionHeading
            id="hiw-does"
            title={copy.doesTitle}
            lead={copy.doesLead}
          />
          <div
            className={
              AGENCY_SIGN_IN_ENABLED
                ? "mt-12 grid gap-10 lg:grid-cols-2 lg:gap-16"
                : "mt-12 grid gap-10 lg:gap-16"
            }
          >
            <StatementList
              title={copy.weDo}
              items={copy.weDoItems}
              icon="check"
            />
            <StatementList
              title={copy.weDoNot}
              items={copy.weDoNotItems}
              icon="x"
            />
          </div>
        </Container>
      </section>

      <section aria-labelledby="hiw-people">
        <Container className="py-16 sm:py-24">
          <SectionHeading
            id="hiw-people"
            title={copy.peopleTitle}
            lead={copy.peopleLead}
          />
          <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-16">
            <StatementList
              title={copy.parents.title}
              items={copy.parents.items}
              icon="user"
            />
            {/* Agency accounts are paused (D-0052); the section comes back with the flag. */}
            {AGENCY_SIGN_IN_ENABLED && (
              <StatementList
                title={copy.agents.title}
                items={copy.agents.items}
                icon="user"
              />
            )}
          </div>
        </Container>
      </section>

      <Faq locale={locale} />
      <ClosingCta locale={locale} />
    </>
  );
}

/**
 * A heading over a ruled list. The icon beside each line is decoration (a
 * tick for what we do, a cross for what we do not); the sentence carries the
 * meaning, so nothing here depends on the glyph or on colour.
 */
function StatementList({
  title,
  items,
  icon,
}: {
  title: string;
  items: readonly string[];
  icon: "check" | "x" | "user";
}) {
  return (
    <div className="min-w-0">
      <Heading level={3} size="h3" className="text-ink">
        {title}
      </Heading>
      <ul className="border-line mt-4 border-t">
        {items.map((item) => (
          <li key={item} className="border-line flex gap-3 border-b py-4">
            <Icon
              name={icon}
              size={18}
              className="text-ink-muted mt-1 shrink-0"
            />
            <span className="text-ink min-w-0 text-base leading-relaxed">
              {item}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
