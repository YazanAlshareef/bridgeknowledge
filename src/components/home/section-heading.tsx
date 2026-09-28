import type { ReactNode } from "react";

/**
 * The heading + lead pair every homepage section opens with, so the page
 * keeps one rhythm. `id` is what the section's `aria-labelledby` points at —
 * it gives each section an accessible name, which is also how the
 * end-to-end tests find them.
 */
export function SectionHeading({
  id,
  title,
  lead,
}: {
  id: string;
  title: string;
  lead?: ReactNode;
}) {
  return (
    <div className="max-w-2xl">
      <h2
        id={id}
        className="text-ink text-2xl font-bold tracking-tight text-balance sm:text-3xl"
      >
        {title}
      </h2>
      {lead && (
        <p className="text-ink-muted mt-3 text-base leading-relaxed">{lead}</p>
      )}
    </div>
  );
}
