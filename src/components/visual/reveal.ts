/**
 * The logic behind `RevealObserver` (D-0076): which `[data-reveal]` elements
 * to hide until they scroll into view, and when to show them. Plain DOM, no
 * React, so it can be tested with fakes.
 *
 * It follows the rules `mask-reveal.ts` set, because an element hidden by a
 * script that never finishes the job is a hole in the page:
 *
 * 1. Script applies the hidden state, CSS never does on its own. The server's
 *    markup has no `bk-reveal-ready` class, so with no script, no
 *    `IntersectionObserver` or a script that never arrives, everything is
 *    simply there.
 * 2. A reduced-motion visitor is never hidden: no class is added (and the CSS
 *    sits inside `prefers-reduced-motion: no-preference` as well).
 * 3. Only an element that is wholly BELOW the viewport when the scan runs is
 *    hidden. Something already on screen, or already scrolled past, is left
 *    alone, so a late script never hides what someone has started to read
 *    (the reason `MAX_LATE_MS` exists for the headline; here position is the
 *    test, which is exact where elapsed time is a guess).
 * 4. Each element reveals once: it is unobserved the moment it plays.
 */

export const REVEAL_ATTRIBUTE = "data-reveal";
export const REVEAL_READY_CLASS = "bk-reveal-ready";
export const REVEAL_IN_CLASS = "bk-reveal-in";

export interface RevealEnv {
  IntersectionObserver?: typeof IntersectionObserver;
  reducedMotion: () => boolean;
  hidden: () => boolean;
  /** Height of the viewport in CSS pixels. */
  viewportHeight: () => number;
}

export function browserRevealEnv(): RevealEnv {
  return {
    IntersectionObserver:
      typeof IntersectionObserver === "undefined"
        ? undefined
        : IntersectionObserver,
    reducedMotion: () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    hidden: () => document.visibilityState === "hidden",
    viewportHeight: () => window.innerHeight,
  };
}

export interface Revealer {
  /** Hide and watch the not-yet-seen `[data-reveal]` elements under `root`. */
  scan: (root: ParentNode) => void;
  disconnect: () => void;
}

const NOOP: Revealer = { scan: () => {}, disconnect: () => {} };

export function createRevealer(env: RevealEnv = browserRevealEnv()): Revealer {
  if (!env.IntersectionObserver) return NOOP;
  if (env.reducedMotion()) return NOOP;

  const observer = new env.IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add(REVEAL_IN_CLASS);
        observer.unobserve(entry.target);
        watching.delete(entry.target);
      }
    },
    // A little inside the bottom edge, so a tile does not play while only its
    // top pixel is showing.
    { threshold: 0.01, rootMargin: "0px 0px -6% 0px" },
  );

  // Elements this revealer hid and is still watching, so `disconnect` can undo
  // the hiding it can no longer reverse (StrictMode mounts, cleans up and
  // mounts again; the second scan skips anything still marked ready).
  const watching = new Set<Element>();

  return {
    scan(root) {
      // A background tab will not paint the motion; leave the page as served.
      if (env.hidden()) return;
      const below = env.viewportHeight();
      for (const element of root.querySelectorAll(`[${REVEAL_ATTRIBUTE}]`)) {
        const { classList } = element;
        if (
          classList.contains(REVEAL_READY_CLASS) ||
          classList.contains(REVEAL_IN_CLASS)
        ) {
          continue;
        }
        // Wholly below the fold, or leave it alone. An element with no box
        // (display: none) reports top 0 and is skipped here too.
        if (element.getBoundingClientRect().top < below) continue;
        // Only now is it safe to hide: an observer exists to bring it back.
        classList.add(REVEAL_READY_CLASS);
        observer.observe(element);
        watching.add(element);
      }
    },
    disconnect() {
      observer.disconnect();
      for (const element of watching) {
        if (!element.classList.contains(REVEAL_IN_CLASS)) {
          element.classList.remove(REVEAL_READY_CLASS);
        }
      }
      watching.clear();
    },
  };
}
