"use client";

import { useLayoutEffect } from "react";

import {
  adoptViewTransitionNames,
  settleViewTransition,
  type NamedTarget,
} from "@/lib/view-transition";

import {
  schoolTransitionNames,
  takeSchoolTransition,
} from "./school-transition";

/**
 * The receiving end of the card-to-school transition. Renders nothing. When
 * this page was entered from that school's card, it names the page's picture
 * (the city drawing or the photographs, `[data-vt-target="media"]`) and its
 * heading (the header's `h1`) to match the card's picture and name, then tells
 * the transition the new page is ready. The card's picture lands on the page's
 * own picture, the same drawing at a larger size, rather than on the header
 * band, which has no picture to match. For any other way of arriving (a link, a
 * reload, back) it names nothing and only settles.
 */
export function SchoolTransitionTarget({ schoolId }: { schoolId: string }) {
  useLayoutEffect(() => {
    if (takeSchoolTransition(schoolId)) {
      const names = schoolTransitionNames(schoolId);
      const media = document.querySelector<HTMLElement>(
        '[data-vt-target="media"]',
      );
      const header = document.querySelector<HTMLElement>("[data-vt-header]");
      const title = header?.querySelector<HTMLElement>("h1");
      const targets: NamedTarget[] = [];
      if (media) targets.push({ element: media, name: names.media });
      if (title) targets.push({ element: title, name: names.name });
      adoptViewTransitionNames(targets);
    }
    settleViewTransition();
  }, [schoolId]);
  return null;
}
