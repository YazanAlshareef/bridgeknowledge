import { Badge } from "@/components/ui/badge";
import type { ApplicationStatus } from "@/server/domain/enums";

import { APPLICATION_STATUS_TONE } from "./status-tone";

/**
 * An application's status as a Badge: the words are the meaning, the tone is a
 * second cue. `label` is already in the audience's own wording
 * (`APPLICATION_STATUS_LABEL`), so the applicant's "Not successful" and the
 * school's "Rejected" both come through here.
 */
export function StatusBadge({
  status,
  label,
  className,
}: {
  status: ApplicationStatus;
  label: string;
  className?: string;
}) {
  return (
    <Badge tone={APPLICATION_STATUS_TONE[status]} className={className}>
      {label}
    </Badge>
  );
}
