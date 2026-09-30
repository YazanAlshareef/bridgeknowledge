import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { Heading, type HeadingLevel } from "./heading";
import { Icon, type IconName } from "./icon";

const DEFAULTS: Record<Locale, { title: string; description: string }> = {
  en: {
    title: "Something went wrong",
    description: "We could not load this. Please try again.",
  },
  ar: {
    title: "صار خلل",
    description: "ما قدرنا نحمّل هذا. جرّب مرة ثانية.",
  },
};

/**
 * A failure inside a page: a search that errored, a panel that could not
 * load. `role="alert"` so it is announced when it appears. For a whole-page
 * failure use ErrorNotice; the older discovery/ErrorState.tsx stays until its
 * pages migrate.
 *
 * Do not put internals in `description` (no stack, no SQL, no ids); give the
 * person something to do, through `action`.
 */
export function ErrorState({
  title,
  description,
  action,
  icon = "alert-triangle",
  locale = "en",
  headingLevel = 2,
  className,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  icon?: IconName;
  /** Language of the default title and description. */
  locale?: Locale;
  headingLevel?: HeadingLevel;
  className?: string;
}) {
  const defaults = DEFAULTS[locale];
  return (
    <div
      role="alert"
      className={cn(
        "border-line bg-surface-sunken rounded-card border p-8 text-center sm:p-12",
        className,
      )}
    >
      <Icon name={icon} size={28} className="text-danger mx-auto mb-4" />
      <Heading level={headingLevel} size="h3">
        {title ?? defaults.title}
      </Heading>
      <p className="text-ink-muted mx-auto mt-2 max-w-md text-sm">
        {description ?? defaults.description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
