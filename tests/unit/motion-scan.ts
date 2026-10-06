/**
 * Finds motion values that did not come from the motion tokens.
 *
 * The motion tokens (D-0030, `src/design/tokens.ts`, `globals.css`) are three
 * durations (120, 200, 320 ms) and two easings (`standard`, `emphasised`). A
 * transition written with its own `250ms` or `cubic-bezier(...)` is a place
 * where the product quietly stops moving like itself, and nothing in lint,
 * typecheck or the build can see it. This reads source text and reports each
 * such value.
 *
 * What counts as a violation:
 * - a `cubic-bezier(` anywhere but the token definitions;
 * - a Tailwind `duration-N` whose N is not a token duration, any
 *   `duration-[...]` or `ease-[...]`, or a built-in easing utility
 *   (`ease-in`, `ease-out`, `ease-in-out`, `ease-linear`);
 * - `transition-all` (it animates properties nobody chose);
 * - a time literal (`250ms`, `0.3s`) inside a `transition` or `animation`
 *   declaration in CSS, or a `transitionDuration` / `animationDuration` in TS;
 * - an `animate-*` utility other than the three that carry no authored timing.
 *
 * `delay` is a stagger, not a duration, and is not scanned.
 */

export const TOKEN_DURATIONS_MS = [120, 200, 320] as const;

/** Tailwind built-ins whose timing is the spinner's or skeleton's own. */
const ALLOWED_ANIMATE = new Set(["spin", "pulse", "none"]);

export interface MotionViolation {
  line: number;
  rule: string;
  text: string;
}

const TIME_LITERAL = /(^|[^\w.-])\d*\.?\d+m?s\b/;

/** The token definitions themselves are the one place a raw value belongs. */
const TOKEN_DEFINITION = /^\s*--bk-(duration|ease)-[a-z]+\s*:/;

/**
 * `src/design/tokens.ts` holds the typed source of the same values, so a
 * `cubic-bezier(` there is the definition, not a copy.
 */
export function findRawMotion(source: string, file: string): MotionViolation[] {
  const found: MotionViolation[] = [];
  const isTokensFile = file.endsWith("src/design/tokens.ts");
  const isCss = file.endsWith(".css");
  const lines = source.split("\n");

  lines.forEach((text, index) => {
    const line = index + 1;
    const add = (rule: string) => found.push({ line, rule, text: text.trim() });

    if (isTokensFile) return;
    if (isCss && TOKEN_DEFINITION.test(text)) return;

    if (/cubic-bezier\(/.test(text)) add("cubic-bezier outside the tokens");

    for (const match of text.matchAll(/\bduration-(\[[^\]]*\]|\w+)/g)) {
      const value = match[1];
      if (value.startsWith("[")) {
        add(`arbitrary duration ${match[0]}`);
      } else if (/^\d+$/.test(value)) {
        if (
          !(TOKEN_DURATIONS_MS as readonly number[]).includes(Number(value))
        ) {
          add(`duration ${match[0]} is not a token duration`);
        }
      }
    }

    if (/\bease-\[/.test(text)) add("arbitrary easing");
    if (/\bease-(in|out|in-out|linear)\b/.test(text)) {
      add("built-in easing instead of ease-standard / ease-emphasised");
    }
    if (/\btransition-all\b/.test(text)) add("transition-all");

    for (const match of text.matchAll(/\banimate-([a-z-]+)/g)) {
      if (!ALLOWED_ANIMATE.has(match[1])) {
        add(`animate-${match[1]} is not a token-timed animation`);
      }
    }

    if (isCss) {
      // A declaration, not a selector or a comment mentioning the word.
      const declaration = text.match(
        /^\s*(transition|animation)(-duration)?\s*:(.*)$/,
      );
      if (declaration && TIME_LITERAL.test(declaration[3])) {
        // The reduced-motion collapse is not a design duration.
        if (!/0\.01ms\s*!important/.test(declaration[3])) {
          add("time literal in a transition or animation");
        }
      }
    } else if (
      /\b(transitionDuration|animationDuration)\s*:/.test(text) ||
      /\b(transition|animation)\s*:\s*["'`][^"'`]*\d+m?s\b/.test(text)
    ) {
      add("time literal in a style object");
    }
  });

  return found;
}
