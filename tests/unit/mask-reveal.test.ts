import { describe, expect, it } from "vitest";

import {
  MASK_IN_CLASS,
  MASK_READY_CLASS,
  MAX_LATE_MS,
  splitHeadlineWords,
  startMaskReveal,
  type MaskRevealEnv,
} from "@/components/visual/mask-reveal";

function fakeElement() {
  const classes = new Set<string>();
  return {
    element: {
      classList: { add: (c: string) => classes.add(c) },
    } as unknown as Element,
    classes,
  };
}

/** An IntersectionObserver the test fires by hand. */
function fakeObserver() {
  const observers: Array<{
    callback: IntersectionObserverCallback;
    disconnected: boolean;
    observed: Element[];
  }> = [];
  class FakeObserver {
    record: (typeof observers)[number];
    constructor(callback: IntersectionObserverCallback) {
      this.record = { callback, disconnected: false, observed: [] };
      observers.push(this.record);
    }
    observe(element: Element) {
      this.record.observed.push(element);
    }
    disconnect() {
      this.record.disconnected = true;
    }
  }
  const fire = (index: number, isIntersecting: boolean) =>
    observers[index].callback(
      [{ isIntersecting } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  return {
    Ctor: FakeObserver as unknown as typeof IntersectionObserver,
    observers,
    fire,
  };
}

const env = (overrides: Partial<MaskRevealEnv> = {}): MaskRevealEnv => ({
  reducedMotion: () => false,
  sinceNavigation: () => 200,
  hidden: () => false,
  ...overrides,
});

describe("startMaskReveal", () => {
  it("never hides anything where IntersectionObserver is missing", () => {
    const { element, classes } = fakeElement();
    startMaskReveal(element, env({ IntersectionObserver: undefined }));
    expect(classes.size).toBe(0);
  });

  it("never hides anything under reduced motion", () => {
    const { element, classes } = fakeElement();
    const { Ctor, observers } = fakeObserver();
    startMaskReveal(
      element,
      env({ IntersectionObserver: Ctor, reducedMotion: () => true }),
    );
    expect(classes.size).toBe(0);
    expect(observers).toHaveLength(0);
  });

  it("leaves a headline alone when the script is late or the tab is hidden", () => {
    const late = fakeElement();
    const lateObserver = fakeObserver();
    startMaskReveal(
      late.element,
      env({
        IntersectionObserver: lateObserver.Ctor,
        sinceNavigation: () => MAX_LATE_MS + 1,
      }),
    );
    expect(late.classes.size).toBe(0);

    const hidden = fakeElement();
    startMaskReveal(
      hidden.element,
      env({ IntersectionObserver: fakeObserver().Ctor, hidden: () => true }),
    );
    expect(hidden.classes.size).toBe(0);
  });

  it("is a blink, not a second: a late script never replays a headline being read", () => {
    // Found in the browser review: with the script held back 900 ms the
    // server-painted headline was readable for 1.1 s, hidden, and replayed.
    expect(MAX_LATE_MS).toBeLessThanOrEqual(400);
    const late = fakeElement();
    startMaskReveal(
      late.element,
      env({
        IntersectionObserver: fakeObserver().Ctor,
        sinceNavigation: () => 900,
      }),
    );
    expect(late.classes.size).toBe(0);
  });

  it("applies the hidden class only once it can bring the words back", () => {
    const { element, classes } = fakeElement();
    const { Ctor, observers } = fakeObserver();
    startMaskReveal(element, env({ IntersectionObserver: Ctor }));
    // Observing, hidden, and not yet revealed.
    expect(observers).toHaveLength(1);
    expect(observers[0].observed).toEqual([element]);
    expect(classes.has(MASK_READY_CLASS)).toBe(true);
    expect(classes.has(MASK_IN_CLASS)).toBe(false);
  });

  it("reveals once, on first intersection, then disconnects", () => {
    const { element, classes } = fakeElement();
    const { Ctor, observers, fire } = fakeObserver();
    startMaskReveal(element, env({ IntersectionObserver: Ctor }));

    fire(0, false);
    expect(classes.has(MASK_IN_CLASS)).toBe(false);
    expect(observers[0].disconnected).toBe(false);

    fire(0, true);
    expect(classes.has(MASK_IN_CLASS)).toBe(true);
    expect(observers[0].disconnected).toBe(true);
  });

  it("returns a cleanup that disconnects the observer", () => {
    const { element } = fakeElement();
    const { Ctor, observers } = fakeObserver();
    const stop = startMaskReveal(element, env({ IntersectionObserver: Ctor }));
    stop();
    expect(observers[0].disconnected).toBe(true);
  });
});

describe("splitHeadlineWords", () => {
  it("splits English and Arabic headlines by word, never inside one", () => {
    expect(splitHeadlineWords("Study English abroad")).toEqual([
      "Study",
      "English",
      "abroad",
    ]);
    expect(splitHeadlineWords("ادرس الإنجليزي بالخارج، وأنت فاهم")).toEqual([
      "ادرس",
      "الإنجليزي",
      "بالخارج،",
      "وأنت",
      "فاهم",
    ]);
  });

  it("does not split Arabic that mixes in Latin letters or digits", () => {
    // Each word would become an atomic box, and a Latin run in a right-to-left
    // line would come out in reverse order.
    expect(splitHeadlineWords("ادرس في University of London")).toBeNull();
    expect(splitHeadlineWords("ادرس 12 أسبوع")).toBeNull();
  });

  it("does not split an empty headline", () => {
    expect(splitHeadlineWords("   ")).toBeNull();
  });
});
