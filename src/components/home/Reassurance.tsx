import { HOW_IT_WORKS_COPY } from "@/components/how-it-works/how-it-works-copy";
import { HOME_COPY } from "./home-copy";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import { SITE_COPY } from "@/components/ui/site-copy";
import { TextLink } from "@/components/ui/text-link";
import type { Locale } from "@/lib/locale";

/** `draft`: an application that has not been submitted yet. */
export type ReassuranceVariant = "home" | "draft";

/**
 * The statements this block reuses, taken from `/how-it-works` so they are the
 * same words in the same two languages (the third is the homepage's own), and
 * cannot drift from it. Nothing here is new: it says who Bridge Knowledge is (and is not), whose prices these are
 * and who decides an application. It does not say the service is free,
 * because no page in the repo says so, and it names no register, rating or
 * count.
 */
export function reassurancePoints(
  locale: Locale,
  variant: ReassuranceVariant = "home",
): string[] {
  const copy = HOW_IT_WORKS_COPY[locale];
  const home = HOME_COPY[locale];
  return [
    copy.weDoNotItems[0],
    copy.weDoNotItems[1],
    // Before submission nothing has gone to the school yet, so a draft says
    // what will happen, not what has.
    variant === "draft" ? home.reassuranceDraftReview : home.why[2]?.body,
  ].filter((point): point is string => typeof point === "string");
}

/**
 * A short, plain block of reassurance beside an action: a heading and three
 * ruled statements, no icons and no cards (`bridge-design` section 6).
 * `inline` drops the page-section padding for use inside another page.
 */
export function Reassurance({
  locale,
  id,
  inline = false,
  variant = "home",
}: {
  locale: Locale;
  id: string;
  inline?: boolean;
  variant?: ReassuranceVariant;
}) {
  const heading = HOME_COPY[locale].reassuranceTitle;
  const points = reassurancePoints(locale, variant);
  const body = (
    <div className="border-line border-t pt-6">
      <Heading level={2} size="h3" id={id} className="text-ink">
        {heading}
      </Heading>
      <ul className="mt-4 max-w-3xl space-y-3">
        {points.map((point) => (
          <li key={point} className="text-ink-muted text-base leading-relaxed">
            {point}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm">
        <TextLink href="/how-it-works">{SITE_COPY[locale].howItWorks}</TextLink>
      </p>
    </div>
  );
  return (
    <section aria-labelledby={id}>
      {inline ? body : <Container className="py-10 sm:py-12">{body}</Container>}
    </section>
  );
}
