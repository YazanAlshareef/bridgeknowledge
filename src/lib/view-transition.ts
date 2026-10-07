/**
 * Same-document View Transitions, as a progressive enhancement (W8).
 *
 * `document.startViewTransition` snapshots the page, lets an update run, and
 * cross-fades (or morphs named elements) from the old snapshot to the new
 * state. This module is the whole of how the product uses it, and every rule
 * below exists so that it can only ever make a page nicer, never worse:
 *
 * - **Feature-tested.** No `startViewTransition` (Firefox before 144, older
 *   Safari), or no `document` at all (the server), and the update simply runs.
 * - **Skipped for reduced motion.** The update runs at once with no snapshot.
 * - **Never blocks navigation.** The page is frozen on the old snapshot while
 *   the update callback's promise is pending, so that promise is settled by
 *   whichever comes first: the new content rendering (`settleViewTransition`)
 *   or `VIEW_TRANSITION_MAX_WAIT_MS`. A slow server shows the old page for at
 *   most that long, and then the new one, with or without the animation. If
 *   `startViewTransition` throws, the update still runs, once.
 * - **Never hides content.** The transition only animates between two states
 *   that both exist; nothing is removed from the page while it runs.
 * - **Interruptible.** One transition is active at a time. Starting another
 *   skips the first (its snapshot is dropped, its names removed) before the
 *   second begins, so a second filter change mid-transition cancels the first
 *   cleanly instead of stacking.
 * - **No leftovers.** `view-transition-name` is set from here, on the elements
 *   being morphed, and removed when the transition finishes, is skipped or is
 *   cancelled. It is never in a stylesheet or in server-rendered markup: a
 *   name that stays on the page makes every later transition (including the
 *   browser's own) treat that element as separate, and two elements sharing a
 *   name make the whole transition fail.
 *
 * The animation itself is CSS (`::view-transition-*` rules in globals.css),
 * timed with the motion tokens.
 */

/**
 * The longest the old page is held while the new content is on its way. Not a
 * design duration: it caps how long a slow response can keep the page frozen.
 * (While a transition is pending the browser is not painting the page, and
 * while one runs it paints pictures of it: in neither can the page be clicked.)
 */
export const VIEW_TRANSITION_MAX_WAIT_MS = 200;

/** The one element a transition names, and what to call it. */
export interface NamedTarget {
  element: HTMLElement;
  name: string;
}

interface ViewTransitionLike {
  finished: Promise<unknown>;
  ready: Promise<unknown>;
  updateCallbackDone: Promise<unknown>;
  skipTransition(): void;
}

/** What the module needs from the browser, so a test can supply a fake. */
export interface ViewTransitionEnv {
  startViewTransition?: (
    update: () => Promise<void> | void,
  ) => ViewTransitionLike;
  reducedMotion: () => boolean;
  /** The current address as `pathname + search`. */
  currentHref: () => string;
  /** The root element, which carries a transition's `rootClass`. */
  root?: { classList: { add(name: string): void; remove(name: string): void } };
}

function browserEnv(): ViewTransitionEnv | null {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return null;
  }
  return {
    startViewTransition:
      typeof document.startViewTransition === "function"
        ? document.startViewTransition.bind(document)
        : undefined,
    reducedMotion: () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    currentHref: () => window.location.pathname + window.location.search,
    root: document.documentElement,
  };
}

/** Can a transition run here, for this visitor, right now? */
export function canViewTransition(
  env: ViewTransitionEnv | null = browserEnv(),
) {
  return Boolean(env?.startViewTransition) && !env?.reducedMotion();
}

interface ActiveTransition {
  transition: ViewTransitionLike | null;
  targets: NamedTarget[];
  /** A class on the root for this transition's CSS to key on, and where. */
  rootClass: string | null;
  root: ViewTransitionEnv["root"];
  /** Resolves the update callback's promise, letting the new state be shown. */
  release: () => void;
  timer: ReturnType<typeof setTimeout> | null;
  done: boolean;
}

let active: ActiveTransition | null = null;

function applyName({ element, name }: NamedTarget) {
  element.style.setProperty("view-transition-name", name);
}

function removeName({ element, name }: NamedTarget) {
  // Only if it is still ours: a later transition may have named it again.
  if (element.style.getPropertyValue("view-transition-name") === name) {
    element.style.removeProperty("view-transition-name");
  }
}

function finish(entry: ActiveTransition) {
  if (entry.done) return;
  entry.done = true;
  if (entry.timer !== null) clearTimeout(entry.timer);
  entry.timer = null;
  entry.release();
  for (const target of entry.targets) removeName(target);
  entry.targets = [];
  if (entry.rootClass) entry.root?.classList.remove(entry.rootClass);
  entry.rootClass = null;
  if (active === entry) active = null;
}

/**
 * Run `update` (typically a `router.push`) inside a view transition, naming
 * `targets` for the duration. Returns whether a transition was started.
 *
 * `update` is called exactly once, always. `href`, when given, is the address
 * the update navigates to: if it is the page already shown, nothing would
 * change and there would be nothing to wait for, so no transition starts.
 */
export function runViewTransition(
  update: () => void,
  options: {
    targets?: readonly NamedTarget[];
    /**
     * A class to put on the root element for the length of this transition, so
     * the stylesheet can treat it differently from another kind (a filter
     * change leaves the rest of the page still; a page change cross-fades it).
     */
    rootClass?: string;
    /**
     * How long the old page may be held for the new content (default
     * `VIEW_TRANSITION_MAX_WAIT_MS`). A refresh of a list is short: a slow
     * server gets no animation rather than a frozen page. A page change, done
     * once and not repeated, may wait a little longer.
     */
    maxWaitMs?: number;
    href?: string;
    env?: ViewTransitionEnv | null;
  } = {},
): boolean {
  const env = options.env === undefined ? browserEnv() : options.env;
  const sameAddress =
    options.href !== undefined &&
    env !== null &&
    options.href === env.currentHref();

  if (!env || !canViewTransition(env) || sameAddress) {
    update();
    return false;
  }

  // One at a time: skip whatever is still running before starting.
  if (active) cancelViewTransition();

  const entry: ActiveTransition = {
    transition: null,
    targets: [...(options.targets ?? [])],
    rootClass: options.rootClass ?? null,
    root: env.root,
    release: () => {},
    timer: null,
    done: false,
  };
  active = entry;
  for (const target of entry.targets) applyName(target);
  if (entry.rootClass) env.root?.classList.add(entry.rootClass);

  let updated = false;
  const runUpdate = () => {
    if (updated) return;
    updated = true;
    update();
  };

  try {
    const transition = env.startViewTransition!(
      () =>
        new Promise<void>((resolve) => {
          entry.release = resolve;
          if (entry.done) {
            // Cancelled before the browser got round to calling us. The
            // update still runs (a newer navigation will supersede it), and
            // there is nothing to hold the page for.
            resolve();
          } else {
            // Only lets the new state be captured. The transition is not over:
            // its names, its root class and its pictures stay until
            // `finished` (below). Cleaning up here removed the root class
            // while the browser was still painting the transition, so a script
            // that waited for the class clicked straight into the pictures.
            entry.timer = setTimeout(
              () => entry.release(),
              options.maxWaitMs ?? VIEW_TRANSITION_MAX_WAIT_MS,
            );
          }
          runUpdate();
        }),
    );
    entry.transition = transition;
    // A skipped transition rejects `ready`; that is the design, not an error.
    transition.ready.catch(() => {});
    transition.updateCallbackDone.catch(() => {});
    transition.finished.then(
      () => finish(entry),
      () => finish(entry),
    );
    return true;
  } catch {
    finish(entry);
    runUpdate();
    return false;
  }
}

/**
 * The new content has rendered: let the transition capture it. Called from a
 * layout effect on the receiving side. Harmless when nothing is running.
 */
export function settleViewTransition() {
  active?.release();
}

/**
 * Name elements on the RECEIVING side of a running transition (the school
 * page's header, for a card that was clicked), so they pair with the sender's
 * names. The names are removed with the rest when the transition ends. Does
 * nothing, and names nothing, when no transition is running.
 */
export function adoptViewTransitionNames(targets: readonly NamedTarget[]) {
  if (!active || active.done) return;
  for (const target of targets) {
    applyName(target);
    active.targets.push(target);
  }
}

/** Is a transition running right now? (For the receiving side, and tests.) */
export function viewTransitionActive(): boolean {
  return active !== null && !active.done;
}

/** Drop whatever is running without animating. Used by tests and on unmount. */
export function cancelViewTransition() {
  if (!active) return;
  const entry = active;
  entry.transition?.skipTransition();
  finish(entry);
}

/**
 * A click that a browser would treat as "go there in this tab": the primary
 * button with no modifier. A modified click (new tab, new window, download)
 * must keep its native behaviour, so it is never turned into a transition.
 */
export function isPlainLeftClick(event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}
