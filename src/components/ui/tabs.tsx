import { cn } from "@/lib/cn";

import { AnchorTabsSpy } from "./tabs-client";

// The interactive tab widget is a client component; re-exported so callers
// import both kinds of tabs from one place.
export { Tabs, type TabItem } from "./tabs-client";

export interface AnchorTab {
  /** The `id` of the section the link jumps to. */
  id: string;
  label: string;
}

/**
 * In-page navigation: a strip of links to `#section` ids, sticky at the top
 * of the viewport. These are LINKS, not ARIA tabs (they navigate, they do
 * not swap panels), so they are a `nav` with `aria-current` on the link for
 * the section in view.
 *
 * Server-safe; the scroll-spy (`spy`) is the only client part and the strip
 * works fully without it. The strip scrolls sideways when the labels do not
 * fit, with no visible scrollbar. Sections need `scroll-mt-*` at least as
 * tall as the strip (plus any sticky header above it) so a jump does not land
 * underneath.
 *
 * `offset` is the sticky `top-*` class, for a page that has a sticky header
 * of its own above the strip.
 */
export function AnchorTabs({
  items,
  label,
  spy = true,
  offset = "top-0",
  contained = false,
  className,
}: {
  items: readonly AnchorTab[];
  /** Accessible name of the navigation. */
  label: string;
  spy?: boolean;
  offset?: string;
  /**
   * Line the first label up with the page's `Container` (same max width and
   * gutter) instead of the viewport edge. The strip's rule stays full width.
   */
  contained?: boolean;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "border-line bg-paper/90 sticky z-20 border-b backdrop-blur",
        offset,
        className,
      )}
    >
      <div className={cn(contained && "mx-auto w-full max-w-6xl px-1 sm:px-3")}>
        {/* scroll-px-4: a link focused with Tab is scrolled clear of the strip's
            edge. Without it Chrome treats a link with 2px showing as visible
            and leaves it hidden. */}
        <ul className="flex scroll-px-4 [scrollbar-width:none] overflow-x-auto [&::-webkit-scrollbar]:hidden">
          {items.map((item) => (
            <li key={item.id} className="shrink-0">
              <a
                href={`#${item.id}`}
                className="text-ink-muted hover:text-ink aria-[current=true]:border-accent aria-[current=true]:text-ink ease-standard inline-flex h-11 items-center border-b-2 border-transparent px-3 text-sm font-medium whitespace-nowrap transition-colors duration-120"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
      {spy && <AnchorTabsSpy ids={items.map((item) => item.id)} />}
    </nav>
  );
}
