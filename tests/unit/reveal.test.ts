import { describe, expect, it } from "vitest";

import {
  REVEAL_IN_CLASS,
  REVEAL_READY_CLASS,
  createRevealer,
  type RevealEnv,
} from "@/components/visual/reveal";

function fakeElement(top: number) {
  const classes = new Set<string>();
  return {
    element: {
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
        contains: (c: string) => classes.has(c),
      },
      getBoundingClientRect: () => ({ top }),
    } as unknown as Element,
    classes,
  };
}

function fakeObserver() {
  const observed: Element[] = [];
  const unobserved: Element[] = [];
  let callback: IntersectionObserverCallback = () => {};
  let disconnected = false;
  class FakeObserver {
    constructor(cb: IntersectionObserverCallback) {
      callback = cb;
    }
    observe(e: Element) {
      observed.push(e);
    }
    unobserve(e: Element) {
      unobserved.push(e);
    }
    disconnect() {
      disconnected = true;
    }
  }
  return {
    Ctor: FakeObserver as unknown as typeof IntersectionObserver,
    observed,
    unobserved,
    isDisconnected: () => disconnected,
    fire: (target: Element, isIntersecting: boolean) =>
      callback(
        [{ isIntersecting, target } as unknown as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
  };
}

const root = (...els: Element[]) =>
  ({ querySelectorAll: () => els }) as unknown as ParentNode;

function env(over: Partial<RevealEnv> = {}): RevealEnv {
  return {
    reducedMotion: () => false,
    hidden: () => false,
    viewportHeight: () => 800,
    ...over,
  };
}

describe("createRevealer", () => {
  it("hides nothing without IntersectionObserver", () => {
    const below = fakeElement(2000);
    createRevealer(env()).scan(root(below.element));
    expect([...below.classes]).toEqual([]);
  });

  it("hides nothing under reduced motion", () => {
    const io = fakeObserver();
    const below = fakeElement(2000);
    createRevealer(
      env({ IntersectionObserver: io.Ctor, reducedMotion: () => true }),
    ).scan(root(below.element));
    expect([...below.classes]).toEqual([]);
    expect(io.observed).toEqual([]);
  });

  it("hides nothing in a background tab", () => {
    const io = fakeObserver();
    const below = fakeElement(2000);
    createRevealer(
      env({ IntersectionObserver: io.Ctor, hidden: () => true }),
    ).scan(root(below.element));
    expect([...below.classes]).toEqual([]);
  });

  it("leaves an element that is in view or already scrolled past", () => {
    const io = fakeObserver();
    const inView = fakeElement(300);
    const past = fakeElement(-900);
    createRevealer(env({ IntersectionObserver: io.Ctor })).scan(
      root(inView.element, past.element),
    );
    expect([...inView.classes, ...past.classes]).toEqual([]);
    expect(io.observed).toEqual([]);
  });

  it("hides a below-fold element, shows it once it intersects, then stops watching", () => {
    const io = fakeObserver();
    const below = fakeElement(2000);
    const revealer = createRevealer(env({ IntersectionObserver: io.Ctor }));
    revealer.scan(root(below.element));
    expect(below.classes.has(REVEAL_READY_CLASS)).toBe(true);
    expect(io.observed).toEqual([below.element]);

    io.fire(below.element, false);
    expect(below.classes.has(REVEAL_IN_CLASS)).toBe(false);
    io.fire(below.element, true);
    expect(below.classes.has(REVEAL_IN_CLASS)).toBe(true);
    expect(io.unobserved).toEqual([below.element]);
  });

  it("does not watch an element twice when the page is scanned again", () => {
    const io = fakeObserver();
    const below = fakeElement(2000);
    const revealer = createRevealer(env({ IntersectionObserver: io.Ctor }));
    revealer.scan(root(below.element));
    revealer.scan(root(below.element));
    expect(io.observed).toHaveLength(1);
  });

  it("disconnects", () => {
    const io = fakeObserver();
    const revealer = createRevealer(env({ IntersectionObserver: io.Ctor }));
    revealer.disconnect();
    expect(io.isDisconnected()).toBe(true);
  });

  it("un-hides what it was watching when disconnected, so a remount can scan it again", () => {
    const io = fakeObserver();
    const below = fakeElement(2000);
    const shown = fakeElement(2500);
    const first = createRevealer(env({ IntersectionObserver: io.Ctor }));
    first.scan(root(below.element, shown.element));
    io.fire(shown.element, true);
    first.disconnect();
    expect(below.classes.has(REVEAL_READY_CLASS)).toBe(false);
    // Already revealed stays revealed.
    expect(shown.classes.has(REVEAL_IN_CLASS)).toBe(true);
    expect(shown.classes.has(REVEAL_READY_CLASS)).toBe(true);

    const io2 = fakeObserver();
    const second = createRevealer(env({ IntersectionObserver: io2.Ctor }));
    second.scan(root(below.element));
    expect(io2.observed).toEqual([below.element]);
    expect(below.classes.has(REVEAL_READY_CLASS)).toBe(true);
  });
});
