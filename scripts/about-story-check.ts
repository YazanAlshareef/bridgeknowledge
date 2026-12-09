/**
 * The About-story gate (agent workflow audit, item A1).
 *
 *   pnpm exec tsx scripts/about-story-check.ts <batch.json>
 *                 (--pages <dir> | --no-copy-test)
 *                 [--allow <phrase>]... [--schools <file>] [--json]
 *
 * Checks every story in a batch file with the mechanical rules that each
 * researcher and checker used to re-write by hand: word counts, Arabic style
 * (`checkString`), bidi isolates, digits, required keys, URLs, the catalogue
 * slug, and the six-word copy test against saved page text. It says nothing
 * about whether a story is true or well written; a person still reads it.
 *
 * The copy test is not optional. --pages <dir> must hold one saved page-text
 * file per story, named <slug>.txt or <slug>.md (several pages: <slug>.about.txt,
 * <slug>.home.txt, or files inside a <slug>/ folder). A story with no page file
 * fails with "no-page-text"; a page file under 50 words fails with
 * "page-too-short" (save the whole page, not a stub); a story is compared only
 * with its own pages.
 *
 * Other options:
 *   --no-copy-test        skip the copy test on purpose. Without --pages or
 *                         this option the run prints "COPY TEST NOT RUN" and
 *                         exits 1.
 *   --ok-number <slug>:<n>  waive one number that differs because one side
 *                         writes it as a word (Levels 6 and 7 as
 *                         السادس والسابع, "2 weeks" as أسبوعان). The same can be
 *                         written in the story as "numbers_ok": ["6", "7"].
 *                         A waiver is printed in the report, never silent.
 *   --help                print the rules and exit 0.
 *
 * Rules enforced (the numbers are the rule; there is no "shorter is fine"):
 *   English 80 to 150 words. The about-batch-1 README says shorter is fine,
 *   but this gate fails under 80 words; follow the gate unless the owner
 *   changes the rule, in which case change EN_MIN_WORDS and this note.
 *   Arabic 60% to 130% of the English word count (and at least 40 words).
 *
 * `checked_on` may be today or tomorrow (UTC) so a researcher a timezone ahead
 * is not failed.
 *
 * Exit code: 0 all stories pass and the copy test ran (or was waived with
 * --no-copy-test), 1 a story fails or the copy test was not run, 2 bad usage
 * or an unreadable or empty batch.
 */
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkString } from "../tests/unit/arabic-style-check";

export const EN_MIN_WORDS = 80;
export const EN_MAX_WORDS = 150;
/** Arabic runs shorter than English; real batches sit at 0.80 to 0.99. */
export const AR_MIN_RATIO = 0.6;
export const AR_MAX_RATIO = 1.3;
export const AR_ABSOLUTE_MIN_WORDS = 40;
export const COPY_RUN_WORDS = 6;
/** A saved page file with fewer words than this is not a saved page (an empty file would pass the copy test). */
export const MIN_PAGE_WORDS = 50;

const REQUIRED_STRINGS = [
  "slug",
  "school_name",
  "country",
  "website_url",
  "checked_on",
  "about_en",
  "about_ar",
  "about_ar_status",
] as const;

export type ProblemCode =
  | "not-an-object"
  | "missing-key"
  | "en-words"
  | "ar-words"
  | "ar-style"
  | "isolate-balance"
  | "latin-outside-isolate"
  | "numbers"
  | "checked-on"
  | "url-https"
  | "url-host"
  | "slug-unknown"
  | "slug-duplicate"
  | "copy-run"
  | "no-page-text"
  | "page-too-short";

export type Problem = { code: ProblemCode; message: string };

export type StoryResult = {
  slug: string;
  ok: boolean;
  problems: Problem[];
  enWords: number | null;
  arWords: number | null;
  /** Numbers the batch deliberately exempted from the English/Arabic match. */
  waivedNumbers: string[];
};

export type PageText = { name: string; text: string };

export type CheckContext = {
  knownSlugs: ReadonlySet<string>;
  /** Today as YYYY-MM-DD (UTC). `checked_on` may not be later than tomorrow. */
  today: string;
  /** Saved page text, one or more files per story named after its slug. Omit to skip the copy test. */
  pages?: readonly PageText[];
  /** Extra phrases (an address, say) that may be copied from a page. */
  allow?: readonly string[];
  /** Numbers waived per slug from the command line (`--ok-number slug:n`). */
  okNumbers?: Readonly<Record<string, readonly string[]>>;
};

// ---------------------------------------------------------------------------
// Small text helpers
// ---------------------------------------------------------------------------

const BIDI_MARKS = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;
const ISOLATE_OPEN = "\u2068";
const ISOLATE_CLOSE = "\u2069";

/** Whitespace-separated words that carry a letter or a digit. */
export function countWords(text: string): number {
  return text
    .replace(BIDI_MARKS, "")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** True when every U+2068 has a matching U+2069 and none closes early. */
export function isolatesBalanced(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === ISOLATE_OPEN) depth += 1;
    else if (ch === ISOLATE_CLOSE) {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

/** Latin words that sit outside every U+2068 ... U+2069 pair. */
export function latinOutsideIsolates(text: string): string[] {
  let rest = text;
  const pair = new RegExp(
    `${ISOLATE_OPEN}[^${ISOLATE_OPEN}${ISOLATE_CLOSE}]*${ISOLATE_CLOSE}`,
    "g",
  );
  for (let previous = ""; previous !== rest;) {
    previous = rest;
    rest = rest.replace(pair, " ");
  }
  return rest.match(/\p{Script=Latin}+/gu) ?? [];
}

/** Digit groups as numbers: Arabic-Indic digits folded, thousands commas dropped. */
export function numbersIn(text: string): string[] {
  const folded = text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/(\d)[,٬](?=\d{3}(?!\d))/g, "$1");
  return folded.match(/\d+(?:\.\d+)?/g) ?? [];
}

function multisetDifference(from: string[], minus: string[]): string[] {
  const left = [...minus];
  const out: string[] = [];
  for (const item of from) {
    const i = left.indexOf(item);
    if (i >= 0) left.splice(i, 1);
    else out.push(item);
  }
  return out;
}

function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function addDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

// ---------------------------------------------------------------------------
// Six-word copy test
// ---------------------------------------------------------------------------

/** Lower-case words with punctuation gone; curly apostrophes folded. */
export function tokenise(text: string): string[] {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .split(/[^\p{L}\p{N}']+/u)
    .map((t) => t.replace(/^'+|'+$/g, ""))
    .filter((t) => t !== "");
}

const BREAK = "\u0000";

/** Replace each occurrence of an allowed phrase with one break token. */
function maskPhrases(tokens: string[], phrases: string[][]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const hit = phrases.find(
      (p) => p.length > 0 && p.every((w, k) => tokens[i + k] === w),
    );
    if (hit) {
      out.push(BREAK);
      i += hit.length;
    } else {
      out.push(tokens[i]);
      i += 1;
    }
  }
  return out;
}

/**
 * The saved pages that belong to `slug`: `<slug>.txt`, `<slug>.md`,
 * `<slug>.<anything>.txt|md`, or any .txt/.md inside a folder named `<slug>`.
 */
export function pagesFor(slug: string, pages: readonly PageText[]): PageText[] {
  return pages.filter((page) => {
    const parts = page.name.replace(/\\/g, "/").split("/");
    const file = parts[parts.length - 1];
    return (
      parts.slice(0, -1).includes(slug) ||
      file === `${slug}.txt` ||
      file === `${slug}.md` ||
      (file.startsWith(`${slug}.`) && /\.(txt|md)$/i.test(file))
    );
  });
}

export type CopiedRun = { words: string; file: string; length: number };

/**
 * Every run of `COPY_RUN_WORDS` or more consecutive words that `story` shares
 * with a page. The school name and any `allow` phrase are masked out of both
 * sides first, so the name itself never counts.
 */
export function copiedRuns(
  story: string,
  schoolName: string,
  pages: readonly PageText[],
  allow: readonly string[] = [],
): CopiedRun[] {
  const phrases = [schoolName, ...allow]
    .map(tokenise)
    .filter((p) => p.length > 0)
    // Longest first, so a long phrase is not cut short by a name inside it.
    .sort((a, b) => b.length - a.length);
  const storyTokens = maskPhrases(tokenise(story), phrases);
  const marked = new Array<string | null>(storyTokens.length).fill(null);

  for (const page of pages) {
    const pageTokens = maskPhrases(tokenise(page.text), phrases);
    const grams = new Set<string>();
    for (let i = 0; i + COPY_RUN_WORDS <= pageTokens.length; i += 1) {
      const gram = pageTokens.slice(i, i + COPY_RUN_WORDS);
      if (!gram.includes(BREAK)) grams.add(gram.join(" "));
    }
    for (let i = 0; i + COPY_RUN_WORDS <= storyTokens.length; i += 1) {
      const gram = storyTokens.slice(i, i + COPY_RUN_WORDS);
      if (gram.includes(BREAK) || !grams.has(gram.join(" "))) continue;
      for (let k = i; k < i + COPY_RUN_WORDS; k += 1) marked[k] ??= page.name;
    }
  }

  const runs: CopiedRun[] = [];
  let start = -1;
  for (let i = 0; i <= marked.length; i += 1) {
    if (i < marked.length && marked[i] !== null) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      runs.push({
        words: storyTokens.slice(start, i).join(" "),
        file: marked[start] as string,
        length: i - start,
      });
      start = -1;
    }
  }
  return runs;
}

// ---------------------------------------------------------------------------
// One story
// ---------------------------------------------------------------------------

function shorten(text: string, max = 90): string {
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

export function checkStory(story: unknown, ctx: CheckContext): StoryResult {
  const problems: Problem[] = [];
  const add = (code: ProblemCode, message: string) =>
    problems.push({ code, message });

  if (typeof story !== "object" || story === null || Array.isArray(story)) {
    add("not-an-object", "This entry is not an object.");
    return {
      slug: "(unnamed)",
      ok: false,
      problems,
      enWords: null,
      arWords: null,
      waivedNumbers: [],
    };
  }
  const s = story as Record<string, unknown>;
  const slug = isNonEmptyString(s.slug) ? s.slug : "(no slug)";

  const missing: string[] = REQUIRED_STRINGS.filter(
    (k) => !isNonEmptyString(s[k]),
  );
  const sources = s.source_urls;
  const sourcesOk =
    Array.isArray(sources) &&
    sources.length > 0 &&
    sources.every(isNonEmptyString);
  if (!sourcesOk) missing.push("source_urls");
  if (missing.length > 0) {
    add(
      "missing-key",
      `Missing or empty: ${missing.join(", ")}. Every story needs slug, school_name, country, website_url, source_urls, checked_on, about_en, about_ar and about_ar_status.`,
    );
  }

  const en = isNonEmptyString(s.about_en) ? s.about_en : null;
  const ar = isNonEmptyString(s.about_ar) ? s.about_ar : null;
  const enWords = en ? countWords(en) : null;
  const arWords = ar ? countWords(ar) : null;

  if (enWords !== null && (enWords < EN_MIN_WORDS || enWords > EN_MAX_WORDS)) {
    add(
      "en-words",
      `The English is ${enWords} words; it must be ${EN_MIN_WORDS} to ${EN_MAX_WORDS}.`,
    );
  }
  if (arWords !== null) {
    // The ratio only means something when the English is itself in range;
    // otherwise one short English text would fail twice.
    const enUsable =
      enWords !== null && enWords >= EN_MIN_WORDS && enWords <= EN_MAX_WORDS;
    const low = enUsable
      ? Math.max(AR_ABSOLUTE_MIN_WORDS, Math.ceil(enWords * AR_MIN_RATIO))
      : AR_ABSOLUTE_MIN_WORDS;
    const high = enUsable ? Math.floor(enWords * AR_MAX_RATIO) : Infinity;
    if (arWords < low || arWords > high) {
      add(
        "ar-words",
        `The Arabic is ${arWords} words against ${enWords ?? "no"} in English; expected about ${low} to ${Number.isFinite(high) ? high : "more"} (60% to 130% of the English).`,
      );
    }
  }

  if (ar) {
    const finding = checkString(slug, ar);
    const rules = (finding?.rules ?? []).filter(
      (r) => r !== "english-leftover",
    );
    if (rules.length > 0) {
      add(
        "ar-style",
        `The Arabic breaks the style list: ${rules.join(", ")} (see docs/ARABIC_STYLE.md).`,
      );
    }
    if (!isolatesBalanced(ar)) {
      add(
        "isolate-balance",
        "The Arabic has unbalanced U+2068/U+2069 isolates: every U+2068 needs a closing U+2069.",
      );
    } else {
      const latin = latinOutsideIsolates(ar);
      if (latin.length > 0) {
        add(
          "latin-outside-isolate",
          `Latin text outside an isolate in the Arabic: ${latin.slice(0, 6).join(", ")}${latin.length > 6 ? ", ..." : ""}.`,
        );
      }
    }
  }

  const waived = new Set<string>();
  const declared = s.numbers_ok;
  if (declared !== undefined) {
    const valid =
      Array.isArray(declared) &&
      declared.every(
        (n) =>
          (typeof n === "string" || typeof n === "number") &&
          /^\d+(\.\d+)?$/.test(String(n)),
      );
    if (valid)
      for (const n of declared as (string | number)[]) waived.add(String(n));
    else {
      add(
        "numbers",
        'numbers_ok must be a list of plain numbers, for example ["6", "7"].',
      );
    }
  }
  for (const n of ctx.okNumbers?.[slug] ?? []) waived.add(n);
  const waivedNumbers: string[] = [];

  if (en && ar) {
    const enNumbers = numbersIn(en);
    const arNumbers = numbersIn(ar);
    const rawOnlyEn = multisetDifference(enNumbers, arNumbers);
    const rawOnlyAr = multisetDifference(arNumbers, enNumbers);
    const onlyEn = rawOnlyEn.filter((n) => !waived.has(n));
    const onlyAr = rawOnlyAr.filter((n) => !waived.has(n));
    for (const n of [...rawOnlyEn, ...rawOnlyAr]) {
      if (waived.has(n) && !waivedNumbers.includes(n)) waivedNumbers.push(n);
    }
    if (onlyEn.length > 0 || onlyAr.length > 0) {
      const parts = [
        onlyEn.length > 0 ? `only in the English: ${onlyEn.join(", ")}` : "",
        onlyAr.length > 0 ? `only in the Arabic: ${onlyAr.join(", ")}` : "",
      ].filter(Boolean);
      add(
        "numbers",
        `The numbers differ between English and Arabic (${parts.join("; ")}). If one side writes the number as a word, waive it with numbers_ok or --ok-number.`,
      );
    }
  }

  if (isNonEmptyString(s.checked_on)) {
    if (!validIsoDate(s.checked_on)) {
      add(
        "checked-on",
        `checked_on "${s.checked_on}" is not an ISO date (YYYY-MM-DD).`,
      );
    } else if (s.checked_on > addDay(ctx.today)) {
      add(
        "checked-on",
        `checked_on ${s.checked_on} is in the future (today is ${ctx.today}; tomorrow is allowed for timezones).`,
      );
    }
  }

  const urlProblems = checkUrls(
    isNonEmptyString(s.website_url) ? s.website_url : null,
    sourcesOk ? (sources as string[]) : [],
  );
  for (const p of urlProblems) add(p.code, p.message);

  if (isNonEmptyString(s.slug) && !ctx.knownSlugs.has(s.slug)) {
    add(
      "slug-unknown",
      `The slug "${s.slug}" is not in data/catalogue/schools.merged.json.`,
    );
  }

  if (ctx.pages && en && isNonEmptyString(s.school_name)) {
    const own = isNonEmptyString(s.slug) ? pagesFor(s.slug, ctx.pages) : [];
    if (own.length === 0) {
      add(
        "no-page-text",
        `No saved page text for this story: save it as ${slug}.txt (or ${slug}.md) in the pages folder with save-page-text.ts, so the copy test has something to compare with.`,
      );
    } else {
      for (const page of own) {
        const words = countWords(page.text);
        if (words < MIN_PAGE_WORDS) {
          add(
            "page-too-short",
            `${page.name} has only ${words} words (at least ${MIN_PAGE_WORDS} are needed): save the whole page text, not a stub.`,
          );
        }
      }
      for (const run of copiedRuns(en, s.school_name, own, ctx.allow)) {
        add(
          "copy-run",
          `${run.length} words in a row are copied from ${run.file}: "${shorten(run.words)}".`,
        );
      }
    }
  }

  return {
    slug,
    ok: problems.length === 0,
    problems,
    enWords,
    arWords,
    waivedNumbers,
  };
}

function checkUrls(website: string | null, sources: string[]): Problem[] {
  const problems: Problem[] = [];
  const parse = (label: string, raw: string): URL | null => {
    try {
      return new URL(raw);
    } catch {
      problems.push({
        code: "url-https",
        message: `${label} "${raw}" is not a valid URL.`,
      });
      return null;
    }
  };
  const site = website ? parse("website_url", website) : null;
  if (site && site.protocol !== "https:") {
    problems.push({
      code: "url-https",
      message: `website_url must be https (it is ${site.protocol.replace(":", "")}).`,
    });
  }
  for (const raw of sources) {
    const url = parse("source_urls entry", raw);
    if (!url) continue;
    if (url.protocol !== "https:") {
      problems.push({
        code: "url-https",
        message: `Source URL ${raw} must be https.`,
      });
    }
    if (site && hostOf(url) !== hostOf(site)) {
      problems.push({
        code: "url-host",
        message: `Source URL ${raw} is on ${url.hostname}, not the school's website host ${site.hostname}.`,
      });
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------
// A batch
// ---------------------------------------------------------------------------

export function storiesOf(batch: unknown): unknown[] | null {
  if (Array.isArray(batch)) return batch;
  if (typeof batch === "object" && batch !== null) {
    const stories = (batch as { stories?: unknown }).stories;
    if (Array.isArray(stories)) return stories;
  }
  return null;
}

export function checkBatch(batch: unknown, ctx: CheckContext): StoryResult[] {
  const stories = storiesOf(batch) ?? [];
  const results = stories.map((story) => checkStory(story, ctx));
  const seen = new Map<string, number>();
  for (const r of results) seen.set(r.slug, (seen.get(r.slug) ?? 0) + 1);
  for (const r of results) {
    if ((seen.get(r.slug) ?? 0) > 1 && r.slug !== "(no slug)") {
      r.problems.push({
        code: "slug-duplicate",
        message: `The slug "${r.slug}" appears ${seen.get(r.slug)} times in this batch.`,
      });
      r.ok = false;
    }
  }
  return results;
}

export function formatReport(file: string, results: StoryResult[]): string[] {
  const lines = [`${file}: ${results.length} stories`];
  for (const r of results) {
    const counts =
      r.enWords !== null || r.arWords !== null
        ? ` (English ${r.enWords ?? "?"} words, Arabic ${r.arWords ?? "?"} words)`
        : "";
    lines.push(`${r.ok ? "PASS" : "FAIL"} ${r.slug}${counts}`);
    for (const p of r.problems) lines.push(`  - [${p.code}] ${p.message}`);
    if (r.waivedNumbers.length > 0) {
      lines.push(
        `  - numbers waived on purpose (numbers_ok / --ok-number): ${r.waivedNumbers.join(", ")}`,
      );
    }
  }
  const failed = results.filter((r) => !r.ok).length;
  lines.push(
    failed === 0
      ? `Result: all ${results.length} stories pass the mechanical checks. A person still has to read them.`
      : `Result: ${failed} of ${results.length} stories fail.`,
  );
  return lines;
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

const USAGE =
  "Usage: pnpm exec tsx scripts/about-story-check.ts <batch.json> (--pages <dir> | --no-copy-test) [--allow <phrase>]... [--ok-number <slug>:<n>]... [--schools <file>] [--json] [--help]";

const HELP = [
  USAGE,
  "",
  "Rules checked for every story:",
  "  English 80 to 150 words (the about-batch-1 README says shorter is fine; this gate fails under 80, follow the gate).",
  "  Arabic 60% to 130% of the English word count, at least 40 words.",
  "  Arabic passes the style list (tests/unit/arabic-style-check.ts).",
  "  U+2068/U+2069 isolates balanced; no Latin letters outside isolates.",
  "  The same numbers in English and Arabic (waive one with numbers_ok or --ok-number).",
  "  Keys: slug, school_name, country, website_url, source_urls, checked_on, about_en, about_ar, about_ar_status.",
  "  checked_on is an ISO date, not after tomorrow (UTC).",
  "  website_url and every source URL are https, on the website's host.",
  "  The slug is in data/catalogue/schools.merged.json.",
  "  No run of 6 or more words copied from the saved page text: --pages <dir> needs <slug>.txt (or <slug>.md) for every story; a story with none fails.",
  "",
  "The copy test is required: without --pages the tool says COPY TEST NOT RUN and exits 1, unless you pass --no-copy-test to skip it on purpose.",
  "Exit code: 0 pass, 1 a story fails or the copy test was not run, 2 bad usage or an empty or unreadable batch.",
].join("\n");

export type Args = {
  file: string;
  pages: string | null;
  allow: string[];
  schools: string | null;
  json: boolean;
  noCopyTest: boolean;
  help: boolean;
  okNumbers: Record<string, string[]>;
};

export function parseArgs(argv: string[]): Args | string {
  const args: Args = {
    file: "",
    pages: null,
    allow: [],
    schools: null,
    json: false,
    noCopyTest: false,
    help: false,
    okNumbers: {},
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const takesValue = ["--pages", "--allow", "--schools", "--ok-number"];
    let value = "";
    if (takesValue.includes(a)) {
      const next = argv[i + 1];
      if (next === undefined || next === "" || next.startsWith("--")) {
        return `The option ${a} is missing its value.`;
      }
      value = next;
      i += 1;
    }
    if (a === "--pages") args.pages = value;
    else if (a === "--allow") args.allow.push(value);
    else if (a === "--schools") args.schools = value;
    else if (a === "--ok-number") {
      const cut = value.lastIndexOf(":");
      const slug = value.slice(0, cut);
      const n = value.slice(cut + 1);
      if (cut <= 0 || !/^\d+(\.\d+)?$/.test(n)) {
        return `--ok-number needs <slug>:<number>, for example ilsc-sydney:6 (got "${value}").`;
      }
      (args.okNumbers[slug] ??= []).push(n);
    } else if (a === "--json") args.json = true;
    else if (a === "--no-copy-test") args.noCopyTest = true;
    else if (a === "--help" || a === "-h") args.help = true;
    else if (a.startsWith("--")) return `Unknown option ${a}.`;
    else if (args.file === "") args.file = a;
    else return `Unexpected extra argument ${a}.`;
  }
  if (args.help) return args;
  if (args.file === "") return "No batch file given.";
  if (args.pages !== null && args.noCopyTest) {
    return "Give --pages or --no-copy-test, not both.";
  }
  return args;
}

export type Deps = {
  readText: (path: string) => string;
  /** Page text files (.txt, .md) under a directory, recursively. */
  listPages: (dir: string) => PageText[];
  out: (line: string) => void;
  err: (line: string) => void;
  today: () => string;
  defaultSchoolsPath: string;
};

function listPageFiles(dir: string): PageText[] {
  const found: PageText[] = [];
  const walk = (current: string) => {
    for (const name of readdirSync(current).sort()) {
      const full = join(current, name);
      const info = lstatSync(full);
      if (info.isSymbolicLink()) continue; // never follow a link out of the folder
      if (info.isDirectory()) walk(full);
      else if (/\.(txt|md)$/i.test(name)) {
        found.push({
          name: full.slice(dir.length).replace(/^[/\\]+/, "") || name,
          text: readFileSync(full, "utf8"),
        });
      }
    }
  };
  walk(dir);
  return found;
}

export const realDeps: Deps = {
  readText: (path) => readFileSync(path, "utf8"),
  listPages: listPageFiles,
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => console.error(line),
  today: () => new Date().toISOString().slice(0, 10),
  defaultSchoolsPath: fileURLToPath(
    new URL("../data/catalogue/schools.merged.json", import.meta.url),
  ),
};

export function run(argv: string[], deps: Deps = realDeps): number {
  const args = parseArgs(argv);
  if (typeof args === "string") {
    deps.err(`${args}\n${USAGE}`);
    return 2;
  }
  if (args.help) {
    deps.out(HELP);
    return 0;
  }

  let batch: unknown;
  try {
    batch = JSON.parse(deps.readText(args.file));
  } catch (error) {
    deps.err(`Cannot read ${args.file} as JSON: ${(error as Error).message}`);
    return 2;
  }
  if (storiesOf(batch) === null) {
    deps.err(
      `${args.file} is not a list of stories (an array, or an object with a "stories" array).`,
    );
    return 2;
  }

  if ((storiesOf(batch) ?? []).length === 0) {
    deps.err(`${args.file} contains no stories, so there is nothing to check.`);
    return 2;
  }

  let knownSlugs: Set<string>;
  const schoolsPath = args.schools ?? deps.defaultSchoolsPath;
  try {
    const catalogue = JSON.parse(deps.readText(schoolsPath)) as {
      schools?: { slug?: string }[];
    };
    knownSlugs = new Set(
      (catalogue.schools ?? [])
        .map((s) => s.slug)
        .filter((x): x is string => !!x),
    );
  } catch (error) {
    deps.err(
      `Cannot read the school catalogue ${schoolsPath}: ${(error as Error).message}`,
    );
    return 2;
  }

  let pages: PageText[] | undefined;
  if (args.pages !== null) {
    try {
      pages = deps.listPages(args.pages);
    } catch (error) {
      deps.err(
        `Cannot read the pages folder ${args.pages}: ${(error as Error).message}`,
      );
      return 2;
    }
    if (pages.length === 0) {
      deps.err(
        `No .txt or .md page files in ${args.pages}, so the copy test cannot run.`,
      );
      return 2;
    }
  }

  const results = checkBatch(batch, {
    knownSlugs,
    today: deps.today(),
    pages,
    allow: args.allow,
    okNumbers: args.okNumbers,
  });

  const copyTestRan = pages !== undefined;
  const copyTestOk = copyTestRan || args.noCopyTest;
  const allPass = results.every((r) => r.ok);

  if (args.json) {
    deps.out(
      JSON.stringify(
        {
          file: args.file,
          copyTest: pages
            ? { pageFiles: pages.map((p) => p.name) }
            : args.noCopyTest
              ? "skipped on purpose (--no-copy-test)"
              : "NOT RUN",
          ok: allPass && copyTestOk,
          results,
        },
        null,
        2,
      ),
    );
  } else {
    for (const line of formatReport(args.file, results)) deps.out(line);
    if (pages) {
      deps.out(`Copy test: compared against ${pages.length} page file(s).`);
    } else if (args.noCopyTest) {
      deps.out("Copy test: skipped on purpose (--no-copy-test).");
    } else {
      deps.out(
        "COPY TEST NOT RUN: no --pages folder was given, so copied text was not looked for. Save the pages with save-page-text.ts and pass --pages <dir>, or pass --no-copy-test to skip it on purpose.",
      );
    }
  }
  return allPass && copyTestOk ? 0 : 1;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = run(process.argv.slice(2));
}
