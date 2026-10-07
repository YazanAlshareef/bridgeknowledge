import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  adoptViewTransitionNames,
  cancelViewTransition,
  canViewTransition,
  runViewTransition,
  settleViewTransition,
  viewTransitionActive,
  VIEW_TRANSITION_MAX_WAIT_MS,
  type NamedTarget,
  type ViewTransitionEnv,
} from "@/lib/view-transition";

/** An element with just the style surface the module touches. */
function fakeElement() {
  const styles = new Map<string, string>();
  return {
    style: {
      setProperty: (key: string, value: string) => styles.set(key, value),
      getPropertyValue: (key: string) => styles.get(key) ?? "",
      removeProperty: (key: string) => styles.delete(key),
    },
    styles,
  };
}
const target = (name: string) => {
  const el = fakeElement();
  return { el, target: { element: el as unknown as HTMLElement, name } };
};

/** A browser whose transitions the test finishes by hand. */
function fakeBrowser(options: { supported?: boolean; reduced?: boolean } = {}) {
  const { supported = true, reduced = false } = options;
  const started: Array<{
    update: () => Promise<void> | void;
    skipped: boolean;
    finish: () => void;
    callbackRan: boolean;
    ran: () => Promise<void>;
  }> = [];
  const env: ViewTransitionEnv = {
    reducedMotion: () => reduced,
    currentHref: () => "/schools",
    startViewTransition: supported
      ? (update) => {
          let finish!: () => void;
          const finished = new Promise<void>((r) => (finish = r));
          const entry = {
            update,
            skipped: false,
            finish,
            callbackRan: false,
            ran: async () => {
              entry.callbackRan = true;
              await update();
            },
          };
          started.push(entry);
          return {
            finished,
            ready: finished,
            updateCallbackDone: finished,
            skipTransition: () => {
              entry.skipped = true;
              // The spec still calls the callback, then finishes.
              void entry.ran().then(finish);
            },
          };
        }
      : undefined,
  };
  return { env, started };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cancelViewTransition();
  vi.useRealTimers();
});

describe("canViewTransition", () => {
  it("is false without the API, and false under reduced motion", () => {
    expect(canViewTransition(null)).toBe(false);
    expect(canViewTransition(fakeBrowser({ supported: false }).env)).toBe(
      false,
    );
    expect(canViewTransition(fakeBrowser({ reduced: true }).env)).toBe(false);
    expect(canViewTransition(fakeBrowser().env)).toBe(true);
  });
});

describe("runViewTransition", () => {
  it("just runs the update where the API is missing", () => {
    const update = vi.fn();
    const { env } = fakeBrowser({ supported: false });
    expect(runViewTransition(update, { env })).toBe(false);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("just runs the update on the server (no browser at all)", () => {
    const update = vi.fn();
    expect(runViewTransition(update, { env: null })).toBe(false);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("skips the transition for reduced motion and names nothing", () => {
    const update = vi.fn();
    const { env, started } = fakeBrowser({ reduced: true });
    const { el, target: t } = target("bk-results");
    expect(runViewTransition(update, { env, targets: [t] })).toBe(false);
    expect(update).toHaveBeenCalledTimes(1);
    expect(started).toHaveLength(0);
    expect(el.styles.size).toBe(0);
  });

  it("does not start one when the address would not change", () => {
    const update = vi.fn();
    const { env, started } = fakeBrowser();
    expect(runViewTransition(update, { env, href: "/schools" })).toBe(false);
    expect(update).toHaveBeenCalledTimes(1);
    expect(started).toHaveLength(0);
  });

  it("names the targets before the snapshot and removes them when it finishes", async () => {
    const update = vi.fn();
    const { env, started } = fakeBrowser();
    const { el, target: t } = target("bk-results");

    expect(
      runViewTransition(update, { env, targets: [t], href: "/schools?x=1" }),
    ).toBe(true);
    expect(el.styles.get("view-transition-name")).toBe("bk-results");
    expect(update).not.toHaveBeenCalled();

    const callback = started[0].ran();
    expect(update).toHaveBeenCalledTimes(1);
    expect(viewTransitionActive()).toBe(true);

    settleViewTransition();
    await callback;
    started[0].finish();
    await vi.runAllTimersAsync();
    expect(el.styles.size).toBe(0);
    expect(viewTransitionActive()).toBe(false);
  });

  it("holds the old page until the new content settles", async () => {
    const { env, started } = fakeBrowser();
    runViewTransition(() => {}, { env });
    let released = false;
    const callback = started[0].ran().then(() => (released = true));
    await Promise.resolve();
    expect(released).toBe(false);
    settleViewTransition();
    await callback;
    expect(released).toBe(true);
  });

  it("never holds the page longer than the cap, but cleans up only when the transition has finished", async () => {
    const { env, started } = fakeBrowser();
    const classes = new Set<string>();
    env.root = {
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
      },
    };
    const { el, target: t } = target("bk-results");
    runViewTransition(() => {}, {
      env,
      targets: [t],
      rootClass: "bk-vt-results",
    });
    let released = false;
    void started[0].ran().then(() => (released = true));
    await vi.advanceTimersByTimeAsync(VIEW_TRANSITION_MAX_WAIT_MS - 1);
    expect(released).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(released).toBe(true);
    // Released, so the browser can take its "after" picture, but the
    // transition is still running: the name and the root class are still
    // there (removing them here let a script click into the pictures, and
    // would break the pairing if the picture is not yet taken).
    expect(el.styles.get("view-transition-name")).toBe("bk-results");
    expect(classes.has("bk-vt-results")).toBe(true);
    expect(viewTransitionActive()).toBe(true);

    started[0].finish();
    await vi.runAllTimersAsync();
    expect(el.styles.size).toBe(0);
    expect(classes.size).toBe(0);
    expect(viewTransitionActive()).toBe(false);
  });

  it("holds the page only as long as the call allows", async () => {
    const { env, started } = fakeBrowser();
    runViewTransition(() => {}, { env, maxWaitMs: 150 });
    let released = false;
    void started[0].ran().then(() => (released = true));
    await vi.advanceTimersByTimeAsync(149);
    expect(released).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(released).toBe(true);
  });

  it("keeps the default wait short enough that a click is not lost for long", () => {
    // A transition paints pictures instead of the page, so nothing can be
    // clicked while one waits for the server.
    expect(VIEW_TRANSITION_MAX_WAIT_MS).toBeLessThanOrEqual(200);
  });

  it("a second transition cancels the first cleanly", async () => {
    const { env, started } = fakeBrowser();
    const first = target("bk-results");
    const second = target("bk-results");
    const updateA = vi.fn();
    const updateB = vi.fn();

    runViewTransition(updateA, { env, targets: [first.target] });
    runViewTransition(updateB, { env, targets: [second.target] });

    expect(started[0].skipped).toBe(true);
    // The first name is gone before the second is applied: two elements may
    // not share a name.
    await vi.runAllTimersAsync();
    expect(first.el.styles.size).toBe(0);
    expect(second.el.styles.get("view-transition-name")).toBe("bk-results");

    const callback = started[1].ran();
    expect(updateA).toHaveBeenCalledTimes(1);
    expect(updateB).toHaveBeenCalledTimes(1);
    settleViewTransition();
    await callback;
    started[1].finish();
    await vi.runAllTimersAsync();
    expect(second.el.styles.size).toBe(0);
  });

  it("runs the update exactly once even if the API throws", () => {
    const update = vi.fn();
    const { target: t, el } = target("bk-results");
    const env: ViewTransitionEnv = {
      reducedMotion: () => false,
      currentHref: () => "/",
      startViewTransition: () => {
        throw new Error("InvalidStateError");
      },
    };
    expect(runViewTransition(update, { env, targets: [t] })).toBe(false);
    expect(update).toHaveBeenCalledTimes(1);
    expect(el.styles.size).toBe(0);
  });

  it("does not remove a name a later transition has set", async () => {
    const { env, started } = fakeBrowser();
    const { el, target: t } = target("bk-a");
    runViewTransition(() => {}, { env, targets: [t] });
    el.style.setProperty("view-transition-name", "bk-other");
    cancelViewTransition();
    await vi.runAllTimersAsync();
    expect(started[0].skipped).toBe(true);
    expect(el.styles.get("view-transition-name")).toBe("bk-other");
  });
});

describe("rootClass", () => {
  it("is on the root for the length of the transition and gone after", async () => {
    const classes = new Set<string>();
    const { env, started } = fakeBrowser();
    env.root = {
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
      },
    };
    runViewTransition(() => {}, { env, rootClass: "bk-vt-results" });
    expect(classes.has("bk-vt-results")).toBe(true);

    const callback = started[0].ran();
    settleViewTransition();
    await callback;
    started[0].finish();
    await vi.runAllTimersAsync();
    expect(classes.size).toBe(0);
  });

  it("is removed when the transition is cancelled by another", () => {
    const classes = new Set<string>();
    const { env } = fakeBrowser();
    env.root = {
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
      },
    };
    runViewTransition(() => {}, { env, rootClass: "a" });
    runViewTransition(() => {}, { env, rootClass: "b" });
    expect([...classes]).toEqual(["b"]);
  });
});

describe("adoptViewTransitionNames", () => {
  it("names the receiving side and removes it with the transition", async () => {
    const { env, started } = fakeBrowser();
    const sender = target("bk-school-1-name");
    const receiver = target("bk-school-1-name");
    runViewTransition(() => {}, { env, targets: [sender.target] });
    adoptViewTransitionNames([receiver.target]);
    expect(receiver.el.styles.get("view-transition-name")).toBe(
      "bk-school-1-name",
    );

    settleViewTransition();
    started[0].finish();
    await vi.runAllTimersAsync();
    expect(receiver.el.styles.size).toBe(0);
    expect(sender.el.styles.size).toBe(0);
  });

  it("names nothing when no transition is running", () => {
    const { el, target: t } = target("bk-school-1-name");
    adoptViewTransitionNames([t as NamedTarget]);
    expect(el.styles.size).toBe(0);
  });
});
