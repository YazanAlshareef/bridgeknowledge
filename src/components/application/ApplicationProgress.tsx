import { Icon } from "@/components/ui/icon";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";
import type { ApplicationStatus } from "@/server/domain/enums";

import { PROGRESS_STAGES, progressTrack } from "./progress";
import { PROGRESS_COPY } from "./progress-copy";

/**
 * Where an application is on the way to a confirmed place, with a plain
 * "what happens next". The track is derived from the status alone (see
 * `progressTrack`), so it can never show a stage the application has not
 * reached. `showNext` is for the applicant; a school already sees its own
 * actions in the timeline.
 */
export function ApplicationProgress({
  status,
  locale,
  showNext,
}: {
  status: ApplicationStatus;
  locale: Locale;
  showNext: boolean;
}) {
  const copy = PROGRESS_COPY[locale];
  const track = progressTrack(status);
  const current = track?.findIndex((step) => step.state === "current") ?? -1;

  return (
    <div className="space-y-5">
      {track && (
        <>
          <p className="text-accent-2-strong text-sm font-semibold tabular-nums">
            {copy.stepOf(current + 1, PROGRESS_STAGES.length)}
          </p>
          {/* Not the shared Stepper: it marks the current step aria-current, and the
              journey rail below is already the page's one "current step". */}
          <ol className="flex flex-col gap-4 sm:flex-row sm:gap-3">
            {track.map((step, index) => (
              <li
                key={step.stage}
                className={cn(
                  "flex flex-1 items-start gap-3 border-s-2 ps-4 sm:border-s-0 sm:border-t-2 sm:ps-0 sm:pt-3",
                  step.state === "upcoming" ? "border-line" : "border-accent",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-medium tabular-nums",
                    step.state === "done" && "bg-accent text-accent-ink",
                    step.state === "current" &&
                      "border-accent bg-surface text-accent border-2",
                    step.state === "upcoming" &&
                      "border-line-strong text-ink-muted border",
                  )}
                >
                  {step.state === "done" ? (
                    <Icon name="check" size={14} />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={cn(
                    "text-sm font-medium",
                    step.state === "upcoming" ? "text-ink-muted" : "text-ink",
                  )}
                >
                  {copy.stages[step.stage]}
                  <VisuallyHidden>. {copy.state[step.state]}</VisuallyHidden>
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      {showNext && (
        <div className="bg-accent-subtle rounded-card flex items-start gap-3 p-4">
          <Icon name="info" size={20} className="text-accent mt-0.5 shrink-0" />
          <div>
            <p className="text-ink font-medium">{copy.nextEyebrow}</p>
            <p className="text-ink mt-1 text-sm">{copy.next[status]}</p>
          </div>
        </div>
      )}
    </div>
  );
}
