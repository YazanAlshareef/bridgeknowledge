"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

/**
 * Loaded only in the browser, and only once the page is otherwise done.
 *
 * `ssr: false` keeps the shader out of the server render, and the dynamic
 * import keeps it out of the initial bundle, so nothing about this panel can
 * delay first paint or the search form below it.
 */
const HeroCanvas = dynamic(() => import("./hero-canvas"), { ssr: false });

/**
 * The hero's decorative panel.
 *
 * The static gradient below is the REAL fallback, not a placeholder: it is
 * what a reduced-motion visitor, a small screen, a device without WebGL, or
 * anyone whose JavaScript has not arrived actually sees, and it has to look
 * finished on its own. The canvas is an enhancement layered on top.
 *
 * It stays decorative. No text sits on it, so no contrast pair depends on
 * whatever colour a given frame happens to land on — a headline over a moving
 * surface is a headline whose legibility changes by the second.
 */
export function HeroVisual() {
  const [enhance, setEnhance] = useState(false);

  useEffect(() => {
    const motionOk = window.matchMedia(
      "(prefers-reduced-motion: no-preference)",
    );
    // Wide viewports only. On a phone this is a battery cost behind a panel
    // the visitor scrolls past on their way to the search box.
    const wideEnough = window.matchMedia("(min-width: 768px)");

    const update = () => setEnhance(motionOk.matches && wideEnough.matches);
    update();

    motionOk.addEventListener("change", update);
    wideEnough.addEventListener("change", update);
    return () => {
      motionOk.removeEventListener("change", update);
      wideEnough.removeEventListener("change", update);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="rounded-token-lg from-primary-subtle to-primary relative isolate h-48 w-full overflow-hidden bg-gradient-to-br sm:h-64 lg:h-full lg:min-h-[22rem]"
    >
      {enhance && <HeroCanvas />}
    </div>
  );
}
