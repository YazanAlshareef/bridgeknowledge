/**
 * The checks behind `arabic-style.test.ts`, as plain functions over a string,
 * so a test can feed them a made-up sentence and see them catch it. The rules
 * themselves live in `data/arabic-style.ts`; nothing here is a style decision.
 */
import {
  BANNED,
  ENGLISH_ALLOWED,
  HIJAZI_MARKERS,
  NAJDI_MARKERS,
  type BannedEntry,
} from "./data/arabic-style";

const LETTER = String.raw`ء-ي`;
const CLITIC = String.raw`[وفبلك]{0,2}(?:ال)?`;

/** Diacritics, tatweel and bidi marks out; alef and yaa variants folded. */
export function normalise(text: string): string {
  return text
    .replace(/[ً-ْٰـ​-‏‪-‮⁦-⁩]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي");
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function wordRegex(words: string[], prefixed: boolean): RegExp {
  const alternatives = words.map((w) => escape(normalise(w))).join("|");
  return new RegExp(
    `(?<![${LETTER}])${prefixed ? CLITIC : ""}(?:${alternatives})(?![${LETTER}])`,
    "u",
  );
}

type Compiled = {
  entry: BannedEntry;
  tests: ((text: string, raw: string) => boolean)[];
};

const COMPILED: Compiled[] = BANNED.map((entry) => {
  const tests: Compiled["tests"] = [];
  if (entry.words) {
    const re = wordRegex(Object.keys(entry.words), true);
    tests.push((t) => re.test(t));
  }
  if (entry.bare) {
    const re = wordRegex(Object.keys(entry.bare), false);
    tests.push((t) => re.test(t));
  }
  for (const { source } of entry.patterns ?? []) {
    const re = new RegExp(source, "u");
    tests.push((t) => re.test(t));
  }
  for (const { source } of entry.rawPatterns ?? []) {
    const re = new RegExp(source, "u");
    tests.push((_, raw) => re.test(raw));
  }
  if (entry.exact) {
    const literals = Object.keys(entry.exact);
    tests.push((_, raw) => literals.some((l) => raw.includes(l)));
  }
  return { entry, tests };
});

/** The ids of every banned-list entry this string breaks, errors and review words alike. */
export function bannedIn(text: string): string[] {
  const normalised = normalise(text);
  return COMPILED.filter(({ tests }) =>
    tests.some((t) => t(normalised, text)),
  ).map(({ entry }) => entry.id);
}

/** Whether a rule id is an enforced error (anything else is a REVIEW word). */
export function isError(id: string): boolean {
  const entry = BANNED.find((e) => e.id === id);
  return entry ? entry.severity === "error" : true;
}

/** The REVIEW rule ids a string breaks: Gulf-white words, counted but never enforced. */
export function reviewIn(text: string): string[] {
  return bannedIn(text).filter((id) => !isError(id));
}

/** True when one string carries both a Hijazi and a Najdi marker. */
export function mixesRegions(text: string): boolean {
  const normalised = normalise(text);
  return (
    wordRegex([...HIJAZI_MARKERS], true).test(normalised) &&
    wordRegex([...NAJDI_MARKERS], true).test(normalised)
  );
}

/** Latin runs in `text` that are neither inside a bidi isolate nor allowed in `file`. */
export function englishLeftovers(text: string, file: string): string[] {
  const outsideIsolates = text
    .replace(/[⁦⁨][\s\S]*?⁩/g, " ")
    .replace(/\{\w*\}/g, " ");
  return (outsideIsolates.match(/[A-Za-z][A-Za-z0-9]*/g) ?? []).filter(
    (run) =>
      !ENGLISH_ALLOWED.some(
        (allowed) =>
          new RegExp(allowed.match).test(run) &&
          (!allowed.onlyIn ||
            allowed.onlyIn.some((prefix) => file.startsWith(prefix))),
      ),
  );
}

export type StyleFinding = { file: string; text: string; rules: string[] };

/** Every ERROR rule a string breaks, or null when it breaks none. REVIEW words are not errors. */
export function checkString(file: string, text: string): StyleFinding | null {
  const rules = [
    ...bannedIn(text).filter(isError),
    ...(mixesRegions(text) ? ["dialect-mix"] : []),
    ...(englishLeftovers(text, file).length > 0 ? ["english-leftover"] : []),
  ];
  return rules.length > 0 ? { file, text, rules } : null;
}

function renderEntry(entry: BannedEntry): string {
  const lines = [
    ...Object.entries(entry.words ?? {}),
    ...Object.entries(entry.bare ?? {}),
    ...Object.entries(entry.exact ?? {}),
    ...(entry.patterns ?? []).map((p) => [p.shown, p.instead]),
    ...(entry.rawPatterns ?? []).map((p) => [p.shown, p.instead]),
  ].map(([from, to]) => `- \`${from}\` → ${to}`);
  return [
    `#### \`${entry.id}\` (${entry.kind})`,
    "",
    entry.why,
    "",
    ...lines,
  ].join("\n");
}

/** The banned list as the guide prints it, errors then review words. `arabic-style.test.ts` keeps them equal. */
export function renderBannedMarkdown(): string {
  const group = (severity: "error" | "review") =>
    BANNED.filter((e) => e.severity === severity)
      .map(renderEntry)
      .join("\n\n");
  return [
    "### ERROR: enforced",
    "",
    group("error"),
    "",
    "### REVIEW: Gulf-white words, counted, never enforced",
    "",
    group("review"),
  ].join("\n");
}

/** The English allow-list as the guide prints it. */
export function renderAllowedMarkdown(): string {
  return ENGLISH_ALLOWED.map(
    (allowed) =>
      `- \`${allowed.match}\`: ${allowed.reason}${
        allowed.onlyIn ? ` Only in \`${allowed.onlyIn.join("`, `")}\`.` : ""
      }`,
  ).join("\n");
}
