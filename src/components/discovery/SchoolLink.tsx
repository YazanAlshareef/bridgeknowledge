"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentPropsWithoutRef, MouseEvent } from "react";

import {
  canViewTransition,
  isPlainLeftClick,
  runViewTransition,
  type NamedTarget,
} from "@/lib/view-transition";

import {
  rememberSchoolTransition,
  schoolTransitionNames,
} from "./school-transition";

/**
 * The link on a school card's name, which carries the card to the school's
 * page: the card's picture and name are named for the length of the
 * transition, and the page's header and heading take the same names, so each
 * morphs into the other (`SchoolTransitionTarget`).
 *
 * Without view transitions, with reduced motion, or for a modified click (new
 * tab), it is exactly the `next/link` it wraps. The names are set on the card
 * being left, only for this click, and removed when the transition ends.
 */
export function SchoolLink({
  schoolId,
  href,
  children,
  ...rest
}: Omit<ComponentPropsWithoutRef<typeof Link>, "href" | "onClick"> & {
  schoolId: string;
  href: string;
}) {
  const router = useRouter();

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!isPlainLeftClick(event.nativeEvent) || !canViewTransition()) return;
    const card = event.currentTarget.closest<HTMLElement>("[data-vt-card]");
    if (!card) return;

    const names = schoolTransitionNames(schoolId);
    const targets: NamedTarget[] = [];
    const media = card.querySelector<HTMLElement>("[data-vt-media]");
    const title = card.querySelector<HTMLElement>("[data-vt-name]");
    if (media) targets.push({ element: media, name: names.media });
    if (title) targets.push({ element: title, name: names.name });

    event.preventDefault();
    rememberSchoolTransition(schoolId);
    runViewTransition(() => router.push(href), {
      targets,
      href,
      rootClass: "bk-vt-school",
    });
  }

  return (
    <Link href={href} onClick={onClick} {...rest}>
      {children}
    </Link>
  );
}
