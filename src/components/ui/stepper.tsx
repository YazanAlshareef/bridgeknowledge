import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { Icon } from "./icon";
import { VisuallyHidden } from "./visually-hidden";

export type StepState = "done" | "current" | "upcoming";

export interface Step {
  label: string;
  description?: string;
  state: StepState;
}

const STATE_TEXT: Record<Locale, Record<StepState, string>> = {
  en: { done: "Completed", current: "Current step", upcoming: "Not started" },
  ar: { done: "مكتملة", current: "الخطوة الحالية", upcoming: "لم تبدأ" },
};

/**
 * A journey shown as an ordered list. The current step carries
 * `aria-current="step"`. State is never colour alone: done shows a tick,
 * current a filled ring, upcoming a plain number, and each step also has
 * visually-hidden text with its state for a screen reader.
 *
 * Layout: vertical on a phone (a rule down the logical start edge), horizontal
 * from `sm` up (a rule across the top of each step). Steps size to their
 * content, so a longer Arabic label wraps instead of overflowing.
 */
export function Stepper({
  steps,
  locale,
  padded = false,
  className,
}: {
  steps: readonly Step[];
  locale: Locale;
  /** Show "01" instead of "1". */
  padded?: boolean;
  className?: string;
}) {
  return (
    <ol className={cn("flex flex-col gap-6 sm:flex-row sm:gap-4", className)}>
      {steps.map((step, index) => {
        const number = padded ? String(index + 1).padStart(2, "0") : index + 1;
        return (
          <li
            key={`${index}-${step.label}`}
            aria-current={step.state === "current" ? "step" : undefined}
            className={cn(
              "flex flex-1 items-start gap-3 border-s-2 ps-4 sm:border-s-0 sm:border-t-2 sm:ps-0 sm:pt-4",
              step.state === "upcoming" ? "border-line" : "border-accent",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-medium tabular-nums",
                step.state === "done" && "bg-accent text-accent-ink",
                step.state === "current" &&
                  "border-accent bg-surface text-accent border-2",
                step.state === "upcoming" &&
                  "border-line-strong text-ink-muted border",
              )}
            >
              {step.state === "done" ? <Icon name="check" size={16} /> : number}
            </span>
            <span className="min-w-0">
              <span
                className={cn(
                  "block text-sm font-medium",
                  step.state === "upcoming" ? "text-ink-muted" : "text-ink",
                )}
              >
                {step.label}
                <VisuallyHidden>
                  . {STATE_TEXT[locale][step.state]}
                </VisuallyHidden>
              </span>
              {step.description && (
                <span className="text-ink-muted mt-0.5 block text-sm">
                  {step.description}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
