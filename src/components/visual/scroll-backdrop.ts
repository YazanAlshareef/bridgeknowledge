/**
 * The logic behind `ScrollBackdrop` (D-0078): which of a few photographs sits
 * behind a band, given how far the visitor has scrolled through it. Plain
 * numbers and a small DOM helper, no React, so it can be tested with fakes.
 *
 * The rules follow `reveal.ts`:
 *
 * 1. The server renders the first photograph and nothing else needs script,
 *    so with no script the band is complete.
 * 2. A reduced-motion visitor is never scroll-linked: nothing is attached and
 *    the first photograph stays.
 * 3. Only `data-active` changes (an index); the crossfade itself is CSS
 *    opacity (D-0034).
 */

export const BACKDROP_ACTIVE_ATTRIBUTE = "data-active";

/**
 * How far through its scroll the band is, from 0 (its top edge is just
 * entering at the bottom of the viewport) to 1 (its bottom edge has just left
 * at the top). Clamped, and 0 for a box with no height.
 */
export function scrollProgress(
  rect: { top: number; height: number },
  viewportHeight: number,
): number {
  const travel = rect.height + viewportHeight;
  if (travel <= 0 || rect.height <= 0) return 0;
  const progress = (viewportHeight - rect.top) / travel;
  return Math.min(1, Math.max(0, progress));
}

/** Which of `count` equal slices of the scroll `progress` falls in. */
export function activeIndex(progress: number, count: number): number {
  if (!Number.isFinite(count) || count <= 1) return 0;
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  return Math.min(count - 1, Math.floor(p * count));
}

export interface BackdropEnv {
  reducedMotion: () => boolean;
  viewportHeight: () => number;
  /** Run `callback` before the next paint; returns a cancel function. */
  frame: (callback: () => void) => () => void;
  /** Listen to scrolling, passively; returns the unlisten function. */
  listen: (callback: () => void) => () => void;
}

export function browserBackdropEnv(): BackdropEnv {
  return {
    reducedMotion: () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    viewportHeight: () => window.innerHeight,
    frame: (callback) => {
      const id = window.requestAnimationFrame(callback);
      return () => window.cancelAnimationFrame(id);
    },
    listen: (callback) => {
      const options = { passive: true } as const;
      window.addEventListener("scroll", callback, options);
      window.addEventListener("resize", callback, options);
      return () => {
        window.removeEventListener("scroll", callback);
        window.removeEventListener("resize", callback);
      };
    },
  };
}

/**
 * Keep `target`'s `data-active` in step with how far `section` has been
 * scrolled through. Returns a stop function. Does nothing (and leaves the
 * server's first photograph) under reduced motion or for fewer than two.
 */
export function linkBackdrop(
  section: Element,
  target: Element,
  count: number,
  env: BackdropEnv = browserBackdropEnv(),
): () => void {
  if (count < 2 || env.reducedMotion()) return () => {};

  let cancel: (() => void) | null = null;
  let pending = false;

  const update = () => {
    pending = false;
    const rect = section.getBoundingClientRect();
    const index = activeIndex(
      scrollProgress(rect, env.viewportHeight()),
      count,
    );
    const next = String(index);
    if (target.getAttribute(BACKDROP_ACTIVE_ATTRIBUTE) !== next) {
      target.setAttribute(BACKDROP_ACTIVE_ATTRIBUTE, next);
    }
  };

  const schedule = () => {
    if (pending) return;
    pending = true;
    cancel = env.frame(update);
  };

  const unlisten = env.listen(schedule);
  schedule();

  return () => {
    unlisten();
    cancel?.();
    cancel = null;
    pending = false;
    target.removeAttribute(BACKDROP_ACTIVE_ATTRIBUTE);
  };
}
