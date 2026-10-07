/**
 * The logic behind `MaskedHeading`: when to hide a headline's words and when
 * to let them rise. Plain DOM, no React, so it can be tested with fakes.
 *
 * It follows `Reveal`'s three rules (see Reveal.tsx), because the failure they
 * guard against is the same one:
 *
 * 1. JavaScript applies the hidden state, CSS never does on its own. The
 *    server-rendered headline has no `bk-mask-ready` class, so it is visible,
 *    selectable and in the accessibility tree whether or not any script runs.
 *    Without `IntersectionObserver` nothing is hidden, because nothing could
 *    bring it back.
 * 2. A reduced-motion visitor is never hidden at all: no class is added, and
 *    the CSS rules sit inside `prefers-reduced-motion: no-preference` as well.
 * 3. It plays once. The observer disconnects after the first reveal.
 *
 * And one rule of its own: **a headline that has already been on screen for a
 * while is left alone.** The server paints the headline, the script arrives,
 * and only then can the words be hidden and raised. If the script is quick,
 * that is a blink; if it is slow, a headline someone has started reading
 * would vanish and replay. Past `MAX_LATE_MS` since the navigation began (a
 * slow connection, or a client-side navigation back to the page, where there
 * is no first paint to play over) nothing is hidden. On a fast load the reveal
 * therefore plays only when the script arrives within a blink of the first
 * paint; on a slower one the headline is simply there.
 */

export const MASK_READY_CLASS = "bk-mask-ready";
export const MASK_IN_CLASS = "bk-mask-in";

/**
 * Not a design duration: how late the script may arrive and still play. The
 * server paints the headline, so a reveal can only hide it again after the fact.
 * Up to about this long that is a blink (the words are hidden for a frame and
 * rise at once); any later and it is a headline someone has started to read
 * vanishing and replaying (found in the W8 review with the script held back
 * 900 ms: readable for 1.1 s, then hidden). So past this, nothing is hidden.
 */
export const MAX_LATE_MS = 400;

export interface MaskRevealEnv {
  IntersectionObserver?: typeof IntersectionObserver;
  reducedMotion: () => boolean;
  /** Milliseconds since the navigation began (`performance.now()`). */
  sinceNavigation: () => number;
  hidden: () => boolean;
}

function browserEnv(): MaskRevealEnv {
  return {
    IntersectionObserver:
      typeof IntersectionObserver === "undefined"
        ? undefined
        : IntersectionObserver,
    reducedMotion: () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    sinceNavigation: () => performance.now(),
    hidden: () => document.visibilityState === "hidden",
  };
}

/** Start the reveal on `element`. Returns what to call on unmount. */
export function startMaskReveal(
  element: Element,
  env: MaskRevealEnv = browserEnv(),
): () => void {
  if (!env.IntersectionObserver) return () => {};
  if (env.reducedMotion()) return () => {};
  if (env.hidden() || env.sinceNavigation() > MAX_LATE_MS) return () => {};

  // Only now is it safe to hide: an observer exists to bring it back.
  element.classList.add(MASK_READY_CLASS);

  const observer = new env.IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        element.classList.add(MASK_IN_CLASS);
        observer.disconnect();
        return;
      }
    },
    { threshold: 0.01 },
  );
  observer.observe(element);
  return () => observer.disconnect();
}

/**
 * Split a headline into words for the mask, or return null when it should not
 * be split.
 *
 * Words only: Arabic letters join, and cutting inside a word breaks the
 * joining. A headline that mixes Arabic with Latin letters or digits is not
 * split either: each word becomes an atomic inline box, and in a right-to-left
 * line a run of Latin words (`University of London`) would come out in
 * reverse order.
 */
export function splitHeadlineWords(text: string): string[] | null {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const arabic = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
  if (arabic.test(text) && /[A-Za-z0-9]/.test(text)) return null;
  return words;
}
