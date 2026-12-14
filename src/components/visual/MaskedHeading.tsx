"use client";

import { Fragment, useEffect, useRef, type CSSProperties } from "react";

import {
  Heading,
  type HeadingLevel,
  type HeadingSize,
} from "@/components/ui/heading";

import { splitHeadlineWords, startMaskReveal } from "./mask-reveal";

/**
 * A headline whose words rise out of a line mask once, as the page opens
 * (W8). For the homepage's display headline and the how-it-works hero only: a
 * reveal on every `h1` would stop meaning anything.
 *
 * The words are in the server-rendered markup, in one heading, separated by
 * real spaces: it is a single, selectable, readable heading with no script,
 * and its text is exactly `text`. The motion is CSS (`.bk-mask-*` in
 * globals.css, 320 ms, the emphasised easing, a one-third-of-`fast` stagger),
 * and `startMaskReveal` only decides WHEN to add the classes. The inline-block
 * wrappers are in the markup from the start, so adding the classes moves
 * nothing: the heading is the same size before, during and after.
 *
 * `text` is a string, not children, because the split is by word.
 */
export function MaskedHeading({
  text,
  level,
  size,
  className,
  id,
  accentWord,
}: {
  text: string;
  level: HeadingLevel;
  size?: HeadingSize;
  className?: string;
  id?: string;
  /**
   * The index of one word to underline with a hand-drawn line (D-0080). The
   * line is a decorative inline SVG with no text, so the heading's text and
   * accessible name are exactly `text`.
   */
  accentWord?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const words = splitHeadlineWords(text);

  useEffect(() => {
    const element = ref.current;
    if (!element || !words) return;
    return startMaskReveal(element);
    // `words` is derived from `text`; the reveal belongs to the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Heading level={level} size={size} className={className} id={id}>
      {words ? (
        <span ref={ref} className="bk-mask">
          {words.map((word, index) => (
            <Fragment key={index}>
              {index > 0 && " "}
              <span className="bk-mask-line">
                <span
                  className={
                    index === accentWord
                      ? "bk-mask-word bk-accent-word"
                      : "bk-mask-word"
                  }
                  style={{ "--bk-mask-i": index } as CSSProperties}
                >
                  {word}
                  {index === accentWord && <AccentLine />}
                </span>
              </span>
            </Fragment>
          ))}
        </span>
      ) : (
        text
      )}
    </Heading>
  );
}

/** The underline: drawn by CSS after the headline has risen, static otherwise. */
function AccentLine() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 100 8"
      preserveAspectRatio="none"
      className="bk-accent-line text-band-accent"
    >
      <path
        d="M2 5.5 C 22 1.5, 40 7, 60 3.5 S 88 3, 98 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
