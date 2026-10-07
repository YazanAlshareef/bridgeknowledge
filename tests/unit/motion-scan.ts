/**
 * Finds motion that did not come from the motion tokens, or that animates the
 * wrong thing.
 *
 * The motion tokens (D-0030, `src/design/tokens.ts`, `globals.css`) are three
 * durations (120, 200, 320 ms) and two easings (`standard`, `emphasised`), and
 * the rule is that only compositor-friendly properties animate (`transform`,
 * `translate`, `scale`, `rotate`, `opacity`, `clip-path`), plus colour. A
 * transition written with its own `250ms`, or on `width`, is a place where the
 * product quietly stops moving like itself, and nothing in lint, typecheck or
 * the build can see it. This reads source text and reports each such value.
 *
 * What counts as a violation:
 * - a `cubic-bezier(` anywhere but the token definitions;
 * - a Tailwind `duration-N` whose N is not a token duration, any
 *   `duration-[...]` or `ease-[...]`, or a built-in easing utility;
 * - `transition-all` or `transition: all`, and a transition on a property that
 *   is not in `ANIMATABLE` (CSS `transition` and `transition-property`, a
 *   Tailwind `transition-[a,b]` list, or a named utility such as
 *   `transition-width`), even with a token duration;
 * - a time literal (`250ms`, `0.3s`) in a CSS `transition` or `animation`
 *   declaration, on one line or spread over several, in a rule on its own line
 *   or in a one-line rule, or a `transitionDuration` / `animationDuration` in
 *   TS;
 * - an `animate-*` utility other than the spinner, the pulse and `none`,
 *   including the arbitrary `animate-[...]` form;
 * - a Web Animations `.animate(` call whose options carry a literal duration or
 *   an easing that is not from the tokens.
 *
 * `delay` is a stagger, not a duration, and is not scanned. Comments are
 * ignored, with their line numbers kept.
 */

export const TOKEN_DURATIONS_MS = [120, 200, 320] as const;

/** Tailwind built-ins whose timing is the spinner's or skeleton's own. */
const ALLOWED_ANIMATE = new Set(["spin", "pulse", "none"]);

/**
 * What may transition: movement and fade on the compositor, plus colour. Never
 * a property that changes layout (`width`, `height`, `margin`, `padding`,
 * `top`, `left`, `gap`, `font-size`, ...).
 */
const ANIMATABLE = new Set([
  "transform",
  "translate",
  "scale",
  "rotate",
  "opacity",
  "clip-path",
  "color",
  "background-color",
  "border-color",
  "outline-color",
  "text-decoration-color",
  "fill",
  "stroke",
  "box-shadow",
  "none",
]);

/** `transition-X` utilities that name no layout property. */
const ALLOWED_TRANSITION_UTILITY = new Set([
  "colors",
  "opacity",
  "shadow",
  "transform",
  "none",
  "discrete",
  "normal",
]);

export interface MotionViolation {
  line: number;
  rule: string;
  text: string;
}

const TIME_LITERAL = /(^|[^\w.-])\d*\.?\d+m?s\b/;

/** The token definitions themselves are the one place a raw value belongs. */
const CSS_TOKEN_DEFINITION = /^\s*--bk-(duration|ease)-[a-z]+\s*:/;
const TS_TOKEN_DEFINITION =
  /^\s*(standard|emphasised)\s*:\s*["']cubic-bezier\(/;

/** Blank out comments, keeping every newline so line numbers stay true. */
function stripComments(source: string, css: boolean): string {
  const blank = (match: string) => match.replace(/[^\n]/g, " ");
  let out = source.replace(/\/\*[\s\S]*?\*\//g, blank);
  if (!css) out = out.replace(/(^|\s)\/\/[^\n]*/g, (m) => blank(m));
  return out;
}

function lineOf(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (source[i] === "\n") line += 1;
  return line;
}

/** Split on commas that are not inside parentheses. */
function topLevelCommas(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of value) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else current += ch;
  }
  parts.push(current);
  return parts;
}

/** Whitespace tokens that are not inside parentheses. */
function tokens(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of value) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (/\s/.test(ch) && depth === 0) {
      if (current) out.push(current);
      current = "";
    } else current += ch;
  }
  if (current) out.push(current);
  return out;
}

const EASING_WORD =
  /^(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|allow-discrete|normal)$/;

/** The property names a `transition` shorthand or `transition-property` names. */
function transitionedProperties(value: string, shorthand: boolean): string[] {
  const names: string[] = [];
  for (const part of topLevelCommas(value)) {
    for (const token of tokens(part)) {
      const t = token.toLowerCase();
      if (t === "!important") continue;
      if (shorthand) {
        if (/^[\d.]+m?s$/.test(t)) continue;
        if (EASING_WORD.test(t)) continue;
        if (/^(var|cubic-bezier|steps|calc)\(/.test(t)) continue;
      }
      names.push(t);
      if (shorthand) break;
    }
  }
  return names;
}

function offendingProperties(names: string[]): string[] {
  return names.filter((name) => {
    if (name === "all") return true;
    if (name.startsWith("--")) return false; // custom properties (Tailwind's)
    return !ANIMATABLE.has(name);
  });
}

export function findRawMotion(source: string, file: string): MotionViolation[] {
  const found: MotionViolation[] = [];
  const isCss = file.endsWith(".css");
  const isTokensFile = file.endsWith("src/design/tokens.ts");
  const code = stripComments(source, isCss);
  const lines = code.split("\n");
  const original = source.split("\n");

  const add = (line: number, rule: string) =>
    found.push({ line, rule, text: (original[line - 1] ?? "").trim() });

  // ---- line rules --------------------------------------------------------
  lines.forEach((text, index) => {
    const line = index + 1;
    if (isCss && CSS_TOKEN_DEFINITION.test(text)) return;
    if (isTokensFile && TS_TOKEN_DEFINITION.test(text)) return;

    if (/cubic-bezier\(/.test(text))
      add(line, "cubic-bezier outside the tokens");

    if (isCss || isTokensFile) return; // the rules below read class strings

    for (const match of text.matchAll(/\bduration-(\[[^\]]*\]|\w+)/g)) {
      const value = match[1];
      if (value.startsWith("[")) {
        add(line, `arbitrary duration ${match[0]}`);
      } else if (/^\d+$/.test(value)) {
        if (
          !(TOKEN_DURATIONS_MS as readonly number[]).includes(Number(value))
        ) {
          add(line, `duration ${match[0]} is not a token duration`);
        }
      }
    }

    if (/\bease-\[/.test(text)) add(line, "arbitrary easing");
    if (/\bease-(in|out|in-out|linear)\b/.test(text)) {
      add(line, "built-in easing instead of ease-standard / ease-emphasised");
    }
    if (/(?<![\w-])transition-all\b/.test(text)) add(line, "transition-all");

    for (const match of text.matchAll(/\banimate-(\[[^\]]*\]|[a-z][a-z-]*)/g)) {
      if (!ALLOWED_ANIMATE.has(match[1])) {
        add(line, `animate-${match[1]} is not a token-timed animation`);
      }
    }

    for (const match of text.matchAll(/(?<![\w-])transition-\[([^\]]*)\]/g)) {
      const names = match[1].split(",").map((n) => n.trim().toLowerCase());
      for (const bad of offendingProperties(names)) {
        add(line, `transitions ${bad}, which is not an animatable property`);
      }
    }
    for (const match of text.matchAll(
      /(?<![\w-])transition-([a-z][a-z-]*)\b/g,
    )) {
      if (!ALLOWED_TRANSITION_UTILITY.has(match[1]) && match[1] !== "all") {
        add(line, `transition-${match[1]} transitions a layout property`);
      }
    }

    if (
      /\b(transitionDuration|animationDuration)\s*:/.test(text) ||
      /\b(transition|animation)\s*:\s*["'`][^"'`]*\d+m?s\b/.test(text)
    ) {
      add(line, "time literal in a style object");
    }
    const inline = text.match(
      /\btransition(?:Property)?\s*:\s*["'`]([^"'`]*)["'`]/,
    );
    if (inline) {
      const shorthand = /\s/.test(inline[1].trim());
      for (const bad of offendingProperties(
        transitionedProperties(inline[1], shorthand),
      )) {
        add(line, `transitions ${bad}, which is not an animatable property`);
      }
    }
  });

  // ---- declarations (CSS), which may span lines or share one --------------
  if (isCss) {
    const declaration =
      /(^|[;{}\s])(transition|transition-duration|transition-property|animation|animation-duration)\s*:\s*([^;}]*)/g;
    for (const match of code.matchAll(declaration)) {
      const property = match[2];
      const value = match[3];
      const line = lineOf(code, match.index! + match[1].length);
      const isTiming =
        property === "transition" ||
        property === "transition-duration" ||
        property === "animation" ||
        property === "animation-duration";

      if (isTiming && TIME_LITERAL.test(` ${value}`)) {
        // The reduced-motion collapse is not a design duration.
        if (!/0\.01ms\s*!important/.test(value)) {
          add(line, "time literal in a transition or animation");
        }
      }
      if (property === "transition" || property === "transition-property") {
        const names = transitionedProperties(value, property === "transition");
        for (const bad of offendingProperties(names)) {
          add(line, `transitions ${bad}, which is not an animatable property`);
        }
      }
    }
  }

  // ---- Web Animations ------------------------------------------------------
  if (!isCss) {
    for (const match of code.matchAll(/\.animate\(/g)) {
      let depth = 0;
      let end = match.index! + match[0].length - 1;
      for (; end < code.length; end += 1) {
        if (code[end] === "(") depth += 1;
        if (code[end] === ")") {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      const call = code.slice(match.index!, end + 1);
      const line = lineOf(code, match.index!);
      if (/\bduration\s*:\s*[\d.]+/.test(call)) {
        add(line, "Web Animations call with a literal duration");
      }
      if (
        /\beasing\s*:\s*["'`](?!cubic)/.test(call) ||
        /\bcubic-bezier\(/.test(call)
      ) {
        add(line, "Web Animations call with an easing that is not a token");
      }
    }
  }

  // A rule can trip two checks on one line; report each once.
  const seen = new Set<string>();
  return found.filter((v) => {
    const key = `${v.line}|${v.rule}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
