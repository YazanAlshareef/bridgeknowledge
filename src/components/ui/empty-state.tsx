import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

import { Heading, type HeadingLevel } from "./heading";
import { Icon, type IconName } from "./icon";

/**
 * "Nothing here" — a title, one line of explanation, and a way out. Generic:
 * the caller supplies the words (in the page's locale) and the action, so the
 * same component serves an empty shortlist and an empty search. The older
 * src/components/discovery/EmptyState.tsx is school-search specific and stays
 * until its pages migrate.
 *
 * Say what is true. If data does not exist yet, say that; do not dress an
 * empty area up as content.
 */
export function EmptyState({
  title,
  description,
  action,
  icon,
  headingLevel = 2,
  className,
}: {
  title: string;
  description?: string;
  /** Usually a Button or a link that looks like one. */
  action?: ReactNode;
  icon?: IconName;
  headingLevel?: HeadingLevel;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-line bg-surface-sunken rounded-card border p-8 text-center sm:p-12",
        className,
      )}
    >
      {icon && (
        <Icon name={icon} size={28} className="text-ink-muted mx-auto mb-4" />
      )}
      <Heading level={headingLevel} size="h3">
        {title}
      </Heading>
      {description && (
        <p className="text-ink-muted mx-auto mt-2 max-w-md text-sm">
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
