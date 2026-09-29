"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Makes a group of `<details>` dropdowns behave like menus.
 *
 * The dropdowns are plain `<details>` elements, so they open and close with
 * no JavaScript at all. This adds the three things `<details>` does not do on
 * its own, once JavaScript is available:
 *
 * - opening one closes the others in the group;
 * - a click outside the group closes whichever is open;
 * - Escape closes it and returns focus to its summary.
 *
 * It also closes the open menu after a link inside it is followed, because a
 * client-side navigation keeps the header mounted and would otherwise leave
 * the menu hanging open over the new page.
 */
export function NavMenus({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const menus = () =>
      Array.from(root.querySelectorAll<HTMLDetailsElement>("details"));

    const onToggle = (event: Event) => {
      const opened = event.target as HTMLDetailsElement;
      if (!opened.open) return;
      for (const menu of menus()) {
        if (menu !== opened && !menu.contains(opened)) menu.open = false;
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (root.contains(event.target as Node)) return;
      for (const menu of menus()) menu.open = false;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      for (const menu of menus()) {
        if (!menu.open) continue;
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    };

    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest("a");
      if (!link) return;
      for (const menu of menus()) menu.open = false;
    };

    // `toggle` does not bubble, so it is listened for in the capture phase.
    root.addEventListener("toggle", onToggle, true);
    root.addEventListener("click", onClick);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      root.removeEventListener("toggle", onToggle, true);
      root.removeEventListener("click", onClick);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
