import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import type { Locale } from "@/lib/locale";

import {
  JOURNEY_STEPS_COPY,
  JOURNEY_STEP_HREF,
  JOURNEY_STEP_ICON,
  JOURNEY_STEP_KEYS,
} from "./journey-steps-copy";

/**
 * The six steps from first search to first day, as a numbered path: a coloured
 * number, an icon, the step and what happens in it. Steps that have a public
 * page link to it; the others are plain text. A server component, no script.
 */
export function JourneySteps({ locale }: { locale: Locale }) {
  const copy = JOURNEY_STEPS_COPY[locale];

  return (
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {JOURNEY_STEP_KEYS.map((key, index) => {
        const step = copy.steps[key];
        const href = JOURNEY_STEP_HREF[key];
        return (
          <li
            key={key}
            className="border-line bg-surface rounded-card shadow-card flex gap-4 border p-5"
          >
            <span
              aria-hidden="true"
              className="bg-accent-2 text-accent-2-ink grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums"
            >
              {index + 1}
            </span>
            <span className="min-w-0">
              <span className="text-h3 text-ink flex items-center gap-2 font-semibold rtl:tracking-normal">
                <Icon
                  name={JOURNEY_STEP_ICON[key]}
                  size={20}
                  className="text-accent shrink-0"
                />
                {href ? (
                  <Link href={href} className="hover:text-accent">
                    {step.label}
                  </Link>
                ) : (
                  step.label
                )}
              </span>
              <span className="text-ink-muted mt-2 block text-sm leading-relaxed">
                {step.detail}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
