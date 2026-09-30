import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

import { Icon } from "./icon";

export interface AccordionEntry {
  /** The visible question or heading (the `<summary>`). */
  title: ReactNode;
  content: ReactNode;
  defaultOpen?: boolean;
}

/**
 * Disclosure rows on native `<details>` / `<summary>`: no JavaScript, keyboard
 * and screen-reader behaviour from the browser, and the content is in the
 * page (findable, printable) while closed.
 *
 * `name` makes the group exclusive using the native `details name`
 * attribute: opening one closes the others. Omit it for independent rows.
 * The chevron is not directional (it points down and turns up), so it does
 * not mirror in RTL.
 *
 * Server component. The summary is at least 44px tall, and the marker is
 * hidden in every engine so the chevron is the only affordance.
 */
export function Accordion({
  items,
  name,
  className,
}: {
  items: readonly AccordionEntry[];
  name?: string;
  className?: string;
}) {
  return (
    <div className={cn("border-line border-t", className)}>
      {items.map((item, index) => (
        <details
          key={index}
          name={name}
          open={item.defaultOpen}
          className="group border-line border-b"
        >
          <summary className="ease-standard flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3 text-base font-medium [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">{item.title}</span>
            <Icon
              name="chevron-down"
              className="text-ink-muted ease-standard transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <div className="text-ink-muted pb-4 text-sm">{item.content}</div>
        </details>
      ))}
    </div>
  );
}
