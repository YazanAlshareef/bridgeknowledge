import { Icon } from "@/components/ui/icon";
import { Stepper } from "@/components/ui/stepper";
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
          <Stepper
            locale={locale}
            steps={track.map((step) => ({
              label: copy.stages[step.stage],
              state: step.state,
            }))}
          />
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
