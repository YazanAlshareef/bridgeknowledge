import Link from "next/link";

import { buttonClassName } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { Eyebrow, Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import type { Locale } from "@/lib/locale";
import { localizedHref } from "@/lib/locale-path";

import { DASHBOARD_COPY } from "./dashboard-copy";
import type { NextStep, NextStepRole } from "./next-step";

/**
 * The one thing to do next, at the top of the dashboard. The step comes from
 * `nextStepFor` and the words from `DASHBOARD_COPY`; this only draws them. The
 * call to action is the page's one primary button (everything else on the
 * dashboard is a link or an outline), and it is a link, not a button: it only
 * ever navigates.
 */
export function NextStepCard({
  step,
  role,
  locale,
}: {
  step: NextStep;
  role: NextStepRole;
  locale: Locale;
}) {
  const copy = DASHBOARD_COPY[locale];
  const text = copy.nextStep(step, { role });
  return (
    <section
      aria-labelledby="next-step-heading"
      className="border-line bg-surface rounded-panel min-w-0 border p-6 sm:p-8"
    >
      <Eyebrow tone="accent">{copy.nextStepEyebrow}</Eyebrow>
      {text.subject && (
        <p className="text-ink-muted mt-2 text-sm wrap-anywhere">
          <bdi>{text.subject}</bdi>
        </p>
      )}
      <Heading
        level={2}
        size="h2"
        id="next-step-heading"
        className={cn("wrap-anywhere", text.subject ? "mt-1" : "mt-2")}
      >
        <bdi>{text.title}</bdi>
      </Heading>
      <p className="text-ink-muted mt-3 max-w-prose text-base">
        {text.description}
      </p>
      <Link
        href={localizedHref(text.href, locale)}
        className={buttonClassName("primary", "mt-6")}
      >
        {text.cta}
        <Icon name="arrow-right" size={18} />
      </Link>
    </section>
  );
}
