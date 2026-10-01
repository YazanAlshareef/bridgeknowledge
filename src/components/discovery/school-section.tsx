import type { ReactNode } from "react";

import { Heading } from "@/components/ui/heading";

/**
 * One anchored section of a school's page: a real `<section>` named by its own
 * `h2`, so the heading outline and the landmarks agree with the tab strip.
 * `id` is what a tab links to; the fixed header and tab strip are cleared by
 * the page's `scroll-padding-top`, so the section needs no scroll margin of
 * its own (one added here would stack with it and over-scroll).
 */
export function SchoolSection({
  id,
  title,
  meta,
  children,
}: {
  id: string;
  title: string;
  /** A count or note beside the heading. */
  meta?: ReactNode;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Heading level={2} size="h2" id={headingId}>
          {title}
        </Heading>
        {meta && <p className="text-ink-muted text-sm tabular-nums">{meta}</p>}
      </div>
      {children}
    </section>
  );
}
