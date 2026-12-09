/**
 * Validate the merged school catalogue dataset. No network, no database.
 *
 *   pnpm catalogue:validate                       # data/catalogue/schools.merged.json
 *   pnpm catalogue:validate path/to/file.json
 *
 * Two kinds of finding, never mixed up:
 *
 *  - ISSUES belong to a row. An `error` issue means "this row must not be
 *    loaded as it stands" and is the reason a row is `needs-review`. A
 *    `warning` is worth a human's attention but does not block.
 *  - VIOLATIONS belong to the dataset. A violation means the file itself is
 *    inconsistent (a blocked school marked ready, a ready row that has errors,
 *    a duplicate slug). The command exits 1 on any violation.
 *
 * Facts are never altered here. The validator only reads.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { z } from "zod";

import {
  denylistReason,
  parseCatalogueFile,
} from "@/server/domain/catalogue-import";

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

export const LOAD_STATUSES = [
  "ready",
  "needs-review",
  "waiting-for-price-list",
  "excluded",
] as const;
export type LoadStatus = (typeof LOAD_STATUSES)[number];

/** Never `state-recognised` or `official`: those are labels a register earns, not a school. */
export const ACCREDITATION_KINDS = [
  "claim",
  "verified",
  "registration",
] as const;

export const SCHOOL_TYPES = [
  "language_school",
  "pathway_college",
  "university_pathway_language_centre",
  "other",
] as const;

export const COURSE_TYPES = [
  "general_english",
  "intensive_english",
  "business_english",
  "english_for_academic_purposes",
  "ielts_preparation",
  "toefl_preparation",
  "junior_programme",
  "private_tuition",
] as const;

export const ACCOMMODATION_TYPES = [
  "homestay",
  "student_residence",
  "shared_apartment",
  "private_apartment",
  "hotel",
] as const;

export const PRICE_UNITS = [
  "per_week",
  "per_course",
  "per_night",
  "per_month",
] as const;
/** What the database enum can hold today (see src/server/db/schema/catalog.ts). */
const IMPORTABLE_UNITS = new Set(["per_week", "per_course", "per_night"]);

export type Severity = "error" | "warning";
export interface Issue {
  severity: Severity;
  code: string;
  path: string;
  message: string;
}

/** Schools that may never be loaded, whatever else a row says. */
const BLOCKED_HOSTS: Record<string, string> = {
  "els.edu": "ELS: owner decision to leave out; no-reuse and no-linking terms",
  "ilac.com": "ILAC: its own site says it ceased operations",
  "bellerbys.com":
    "Bellerbys: now a foundation-programme provider with no fees",
  "embassyenglish.com":
    "Embassy English: site refuses automated access, nothing could be collected",
};
const BLOCKED_SLUG_PREFIXES: Record<string, string> = {
  els: BLOCKED_HOSTS["els.edu"]!,
  ilac: BLOCKED_HOSTS["ilac.com"]!,
  bellerbys: BLOCKED_HOSTS["bellerbys.com"]!,
  embassy: BLOCKED_HOSTS["embassyenglish.com"]!,
};

/** Accreditor, association and register hosts: a school's website is never one of these. */
const REGISTRY_HOSTS = [
  "feltom.com",
  "eaquals.org",
  "englishuk.com",
  "languagescanada.ca",
  "qqi.ie",
  "nzqa.govt.nz",
  "englishnewzealand.co.nz",
  "englishsouthafrica.com",
  "cea-accredit.org",
  "dipae.ac.cy",
  "britishcouncil.org",
  "ialc.org",
  "tesda.gov.ph",
  "cricos.education.gov.au",
];

const LOCAL_CURRENCY: Record<string, string> = {
  ie: "EUR",
  mt: "EUR",
  cy: "EUR",
  gb: "GBP",
  us: "USD",
  ca: "CAD",
  au: "AUD",
  nz: "NZD",
  sg: "SGD",
  ph: "PHP",
  za: "ZAR",
  my: "MYR",
};

const OFFICIAL_LABEL =
  /state[- ]recogni[sz]ed|\bofficial(ly)?\b|government[- ](approved|accredited|recogni[sz]ed)|nationally recogni[sz]ed/i;
/** Ranking or superlative wording that a school's own claim must not carry into the catalogue. */
const RANK_CORE =
  "top marks|top[- ](?:rated|ranked|tier|performing)|highest(?: possible|[- ]rated)?|second [a-z ]{0,30}school|among the first|first batch|ranked|ranking|rated|number[- ](?:one|1)|no\\.? ?1|best|leading|judged|world[- ]class|award[- ]winning|outstanding|largest|biggest|most popular|best[- ]value|premium|elite|unrivall?ed|top[- ]notch|finest|famous";
/** Claim strings: bare "top", "first" and "only" count too. */
export const RANKING_WORDS = new RegExp(
  `(\\b(?:${RANK_CORE}|top|first|only)\\b|#1)`,
  "i",
);
/** The summary: "first" and "only" count only as "the first / our only" ("the page says only Level 3" is plain). */
export const RANKING_SUMMARY = new RegExp(
  `(\\b(?:${RANK_CORE}|(?:the|our|its) (?:top|first|only))\\b|#1)`,
  "i",
);
/** "1-3 weeks", "12+ weeks", "5-8 wks", "weeks 1-4". */
const WEEK_RANGE =
  /\b\d+\s*(?:-|–|to)\s*\d+\s*(?:\+\s*)?(?:weeks?|wks?)\b|\b\d+\s*\+\s*(?:weeks?|wks?)\b|\b(?:weeks?|wks?)\s*\d+\s*(?:-|–|to)\s*\d+/gi;
/** "205 for 1 week, 410 for 2, 615 for 3": cumulative totals by length. */
const CUMULATIVE_TOTAL = /\b\d[\d,]*\s+for\s+\d+\b/g;
/** "1 week EUR 200, 5 weeks EUR 995": totals by number of weeks. */
const WEEKS_THEN_TOTAL =
  /\b\d+\s*weeks?\s*[:\-–]?\s*(?:[£€$]|\b(?:AUD|CAD|EUR|GBP|NZD|USD|ZAR|SGD|MYR|PHP)\s?)\s?\d[\d,]*/gi;
const MONEY_IN_TEXT =
  /(?:[£€$]|\b(?:AUD|CAD|EUR|GBP|NZD|USD|ZAR|SGD|MYR|PHP)\s?)\d[\d,]*/g;
/** "Enrolment fee £85", "Registration fee GBP 100", "$250 Admin Fees". */
const CUR = "(?:[£€$]|\\b(?:AUD|CAD|EUR|GBP|NZD|USD|ZAR|SGD|MYR|PHP)\\s?)";
const FEE_NOUN =
  "(?:enrol(?:l)?ment|registration|application|admission|admin(?:istration)?|sign[- ]?up)";
/** "high season ... EUR 180", "peak rate NZD 495", "EUR 180 per week if the start date is in high season" and "EUR 350 a week in the summer peak". */
const SEASON = "(?:high[- ]season|summer peak|peak[- ](?:season|rate|period))";
const HIGH_SEASON_FIGURE = new RegExp(
  [
    `${SEASON}[^.;]{0,60}?${CUR}\\s?(\\d[\\d,]*(?:\\.\\d+)?)`,
    `${CUR}\\s?(\\d[\\d,]*(?:\\.\\d+)?)[^.;]{0,40}?(?:in|during)\\s+(?:the\\s+)?${SEASON}`,
  ].join("|"),
  "gi",
);
/**
 * Wordings that say the stored price is not the whole story by date, even where no higher figure is
 * printed after a currency symbol: a season word with a number near it ("high season 22 Jun to 2 Aug:
 * 210/230"), a figure before the season word ("EUR 310 (high season)"), a summer/winter/Christmas rate,
 * supplement or surcharge, a percentage surcharge tied to a year or season, and "the low-season price
 * is stored" with no figure. Any of these means the quote must be indicative.
 */
const SEASON_NEAR_NUMBER: RegExp[] = [
  /\blow[- ]season\s+(?:price|rate|figure)[^.;]{0,20}?\bstored\b/i,
  new RegExp(`${SEASON}[^.;]{0,60}?\\d`, "i"),
  new RegExp(`${CUR}\\s?\\d[\\d,]*[^.;]{0,40}?\\(?\\s*${SEASON}`, "i"),
];
const SEASONAL_SIGNALS: RegExp[] = [
  /\b(?:summer|winter|christmas|holiday|peak)\b[^.;]{0,25}?\b(?:rate|supplement|surcharge)\b[^.;]{0,40}?\d/i,
  /\b\d+\s*%\s*(?:surcharge|supplement)[^.;]{0,60}?(?:20\d\d|season)/i,
];
const ENROLMENT_FEE_IN_TEXT = new RegExp(
  [
    // "Enrolment fee £85", "Registration costs GBP 100", "sign-up fee of EUR 100"
    `\\b${FEE_NOUN}\\s+(?:fees?|costs?|charges?)\\b[^.;)]{0,25}?${CUR}\\s?\\d`,
    // "one-off registration of GBP 100"
    `\\b${FEE_NOUN}\\s+(?:of|is)\\s*${CUR}\\s?\\d`,
    // "Registration: 100 EUR once"
    `\\b${FEE_NOUN}\\s*[:\\-]\\s*\\d[\\d,]*\\s*${CUR}`,
    // "$250 Admin Fees"
    `${CUR}\\s?\\d[\\d,]*\\s*(?:\\([^)]*\\)\\s*)?(?:enrol(?:l)?ment|registration|admin(?:istration)?|sign[- ]?up)\\s+fees?\\b`,
  ].join("|"),
  "i",
);
/** "Enrolment fee (all enrolments) GBP 85": the fee is stated for every enrolment. */
const ALL_ENROLMENTS_FEE =
  /enrol(?:l)?ment\s+fees?[^.;]{0,30}\ball\s+(?:enrol(?:l)?ments|students|courses)\b|\ball\s+(?:enrol(?:l)?ments|students|courses)\b[^.;]{0,30}enrol(?:l)?ment\s+fees?/i;
const PROMOTION_WORDS =
  /\bpromo(tion|tional)?\b|\bdiscount|reduced from|special offer|early.?bird/i;

// ---------------------------------------------------------------------------
// Zod schemas (structure only; business rules follow in code)
// ---------------------------------------------------------------------------

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function isUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

const isoDate = z
  .string()
  .refine(isRealDate, "must be a real date, YYYY-MM-DD");
const urlString = z.string().refine(isUrl, "must be an absolute URL");
const moneyMinor = z.number().int().nonnegative();
const currencyCode = z
  .string()
  .regex(/^[A-Z]{3}$/, "ISO 4217 code, upper case");

const priceFields = {
  priceAmountMinor: moneyMinor.nullish(),
  currency: currencyCode.nullish(),
  priceUnit: z.enum(PRICE_UNITS).nullish(),
  priceIsFrom: z.boolean().nullish(),
  sourceUrl: urlString,
  checkedOn: isoDate,
  confidence: z.string().min(1),
};

const CourseSchema = z.looseObject({
  title: z.string().min(1),
  courseType: z.enum(COURSE_TYPES).nullish(),
  minWeeks: z.number().int().positive().nullish(),
  maxWeeks: z.number().int().positive().nullish(),
  enrolmentFeeMinor: moneyMinor.nullish(),
  /** The year the stored fee belongs to, where the school's page labels it. */
  feeYear: z.number().int().nullish(),
  /** A later year's fee that the page also publishes (so the stored one is superseded). */
  newerFeeYear: z.number().int().nullish(),
  /**
   * Set only after a full re-read of the school's page showed no year, season or
   * date range anywhere on it or on a linked fee PDF, one price table and no
   * second table or tab. Needs the reason and the re-read date; see checkFeeYear.
   */
  feeYearUnstated: z.boolean().nullish(),
  feeYearUnstatedReason: z.string().nullish(),
  feeYearUnstatedCheckedOn: isoDate.nullish(),
  ...priceFields,
});

const AccommodationSchema = z.looseObject({
  name: z.string().min(1),
  accommodationType: z.enum(ACCOMMODATION_TYPES).nullish(),
  ...priceFields,
});

const AccreditationEntrySchema = z.looseObject({
  kind: z.enum(ACCREDITATION_KINDS),
  body: z.string().min(1),
  sourceUrl: urlString,
  checkedOn: isoDate,
  registerUrl: urlString.nullish(),
  registerShows: z.string().nullish(),
  claimText: z.string().nullish(),
  confidence: z.enum(["VERIFIED", "UNVERIFIED", "REPORTED"]),
});

const RowSchema = z.looseObject({
  id: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "kebab-case"),
  name: z.string().min(1),
  type: z.enum(SCHOOL_TYPES),
  city: z.string().min(1).nullish(),
  country: z
    .string()
    .regex(/^[a-z]{2}$/, "ISO 3166-1 alpha-2, lower case")
    .nullish(),
  websiteUrl: urlString,
  summaryEn: z.string().nullish(),
  yearFounded: z.number().int().min(1700).max(2100).nullish(),
  courses: z.array(CourseSchema),
  accommodation: z.array(AccommodationSchema),
  accreditationEntries: z.array(AccreditationEntrySchema),
  sourceUrls: z.array(urlString).min(1),
  checkedOn: isoDate,
  provenance: z.looseObject({
    branch: z.string().min(1),
    commit: z.string().min(1),
    file: z.string().min(1),
    originalSlug: z.string().min(1),
    originalIndex: z.number().int().nonnegative(),
  }),
  loadStatus: z.enum(LOAD_STATUSES),
  loadStatusReason: z.string().min(1),
});

export type CatalogueRow = z.infer<typeof RowSchema>;
type Loose = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const asRecord = (v: unknown): Loose =>
  v && typeof v === "object" ? (v as Loose) : {};
const asArray = (v: unknown): Loose[] =>
  Array.isArray(v) ? v.map(asRecord) : [];

export function hostOf(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** A search-engine results page is not a source. */
const SEARCH_HOST =
  /(^|\.)(google|bing|duckduckgo|yahoo|baidu|yandex|ecosia)\.[a-z.]+$/;
function isSearchPage(url: unknown): boolean {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    return (
      SEARCH_HOST.test(host) &&
      (u.pathname.startsWith("/search") || u.searchParams.has("q"))
    );
  } catch {
    return false;
  }
}

const isHttps = (url: unknown): boolean =>
  typeof url === "string" && url.startsWith("https://");

function normaliseCity(city: unknown): string {
  return String(city ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\(.*?\)/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function issue(
  severity: Severity,
  code: string,
  path: string,
  message: string,
): Issue {
  return { severity, code, path, message };
}

/**
 * Wider than the importer's list on purpose: group names inside a slug, a
 * hyphen-delimited "els" segment, and a group name used as a host label
 * (toronto.els.example.org), on the website or any source URL.
 */
function denylistWidened(r: Loose): string | null {
  const slug = String(r.slug ?? "").toLowerCase();
  if (/(bellerbys|embassy|ilac)/.test(slug) || /(^|-)els(-|$)/.test(slug))
    return "slug names a school that may never be loaded (ELS, ILAC, Bellerbys, Embassy)";
  const urls = [
    r.websiteUrl,
    ...(Array.isArray(r.sourceUrls) ? r.sourceUrls : []),
  ];
  for (const u of urls) {
    const host = hostOf(u);
    if (!host) continue;
    const labels = host.split(".");
    if (
      labels.some(
        (l) => l === "els" || l === "ilac" || /bellerbys|embassy/.test(l),
      )
    )
      return `host ${host} names a school that may never be loaded (ELS, ILAC, Bellerbys, Embassy)`;
  }
  return null;
}

/** Why this school may never be loaded, or null. */
export function blockedReason(row: unknown): string | null {
  const r = asRecord(row);
  if (r.excluded === true)
    return String(
      r.exclusionReason ?? "marked excluded by the research session",
    );
  if (r.blocked === true) return "marked blocked by the research session";
  const shared = denylistReason(r);
  if (shared) return `importer denylist: ${shared}`;
  const labelled = denylistWidened(r);
  if (labelled) return labelled;
  const host = hostOf(r.websiteUrl);
  if (host) {
    for (const [h, reason] of Object.entries(BLOCKED_HOSTS)) {
      if (host === h || host.endsWith(`.${h}`)) return reason;
    }
  }
  const slug = String(r.slug ?? "");
  for (const [prefix, reason] of Object.entries(BLOCKED_SLUG_PREFIXES)) {
    if (slug === prefix || slug.startsWith(`${prefix}-`)) return reason;
  }
  const conf = asRecord(r.confidence);
  if (/school closed/i.test(String(conf.courses ?? "")))
    return "research session recorded the school as closed";
  return null;
}

/** At least one course with an integer price that the research marked VERIFIED. */
export function hasPricedVerifiedCourse(row: unknown): boolean {
  return asArray(asRecord(row).courses).some(
    (c) =>
      Number.isInteger(c.priceAmountMinor) &&
      String(c.confidence ?? "").startsWith("VERIFIED"),
  );
}

// ---------------------------------------------------------------------------
// Row validation
// ---------------------------------------------------------------------------

function checkPrice(
  item: Loose,
  path: string,
  country: string | null,
  isCourse: boolean,
  out: Issue[],
): void {
  if (item.priceAmountMinor === null || item.priceAmountMinor === undefined)
    return;
  const missing = ["currency", "priceUnit", "priceIsFrom"].filter(
    (f) => item[f] === null || item[f] === undefined,
  );
  for (const f of missing) {
    out.push(
      issue(
        "error",
        "price-basis-incomplete",
        `${path}.${f}`,
        `A price needs a ${f}; none is recorded, so it cannot be loaded.`,
      ),
    );
  }
  const unit = item.priceUnit;
  if (
    isCourse &&
    unit === "per_course" &&
    (item.minWeeks === null || item.minWeeks === undefined)
  ) {
    out.push(
      issue(
        "error",
        "price-basis-incomplete",
        `${path}.minWeeks`,
        "A whole-course price needs the number of weeks it covers; minWeeks is empty.",
      ),
    );
  }
  if (
    isCourse &&
    unit === "per_week" &&
    (item.minWeeks === null || item.minWeeks === undefined)
  ) {
    out.push(
      issue(
        "warning",
        "min-weeks-missing",
        `${path}.minWeeks`,
        "Weekly price without a minimum number of weeks; the importer would default to 1.",
      ),
    );
  }
  const amount = item.priceAmountMinor as number;
  if (amount === 0) {
    out.push(
      issue(
        "error",
        "price-zero",
        `${path}.priceAmountMinor`,
        "A price of 0 is not a price; a figure the page does not show must be null.",
      ),
    );
  }
  const floor: Record<string, number> = {
    per_week: 2000,
    per_night: 500,
    per_course: 5000,
  };
  if (
    typeof unit === "string" &&
    unit in floor &&
    Number.isInteger(amount) &&
    amount > 0 &&
    amount < floor[unit]!
  ) {
    out.push(
      issue(
        "error",
        "price-looks-like-major-units",
        `${path}.priceAmountMinor`,
        `${amount} minor units ${unit.replace("_", " ")} is under ${floor[unit]! / 100} in major units; is this a price in major units, not minor?`,
      ),
    );
  }
  const text0 = [item.priceCovers, item.priceNote]
    .filter((x) => typeof x === "string")
    .join(" ");
  if (Number.isInteger(amount)) {
    // A price that is higher in the high season is a "from" price: the stored one is only the low-season figure.
    const higher = [...text0.matchAll(HIGH_SEASON_FIGURE)]
      .map((m) => Number((m[1] ?? m[2] ?? "0").replace(/,/g, "")))
      .find((n) => Math.round(n * 100) > amount);
    // A season figure the currency-aware rule parsed is judged by that rule (equal to the stored price is fine).
    const parsedSeasonFigure = new RegExp(HIGH_SEASON_FIGURE.source, "i").test(
      text0,
    );
    const seasonalWording =
      higher !== undefined ||
      SEASONAL_SIGNALS.some((re) => re.test(text0)) ||
      (!parsedSeasonFigure && SEASON_NEAR_NUMBER.some((re) => re.test(text0)));
    if (seasonalWording && item.priceVariesBySeason !== true) {
      out.push(
        issue(
          "error",
          "seasonal-price-not-flagged",
          `${path}.priceVariesBySeason`,
          higher !== undefined
            ? `The text prints a higher high-season figure (${higher}); the item must carry priceVariesBySeason: true so the quote is indicative.`
            : "The text says the price depends on the season or date (a season figure, a summer/winter/Christmas rate or supplement, or a surcharge); the item must carry priceVariesBySeason: true so the quote is indicative.",
        ),
      );
    }
    if (higher !== undefined && item.priceIsFrom !== true) {
      out.push(
        issue(
          "error",
          "seasonal-price-not-from",
          `${path}.priceIsFrom`,
          `The text prints a higher high-season figure (${higher}) than the stored price, so the stored price is the lowest of several and must be marked "from".`,
        ),
      );
    }
  }
  if (isCourse && Number.isInteger(amount)) {
    // "1-12 weeks" and "1 to 12 weeks" are one range.
    const ranges = [
      ...new Map(
        (text0.match(WEEK_RANGE) ?? []).map((m) => [
          m.replace(/[^\d+]+/g, "-"),
          m,
        ]),
      ).values(),
    ];
    const amounts = text0.match(MONEY_IN_TEXT) ?? [];
    const hasTiers =
      Array.isArray(item.priceTiers) && item.priceTiers.length > 0;
    // Totals by length only contradict a stored weekly rate.
    const cumulative =
      unit === "per_week"
        ? [
            ...(text0.match(CUMULATIVE_TOTAL) ?? []),
            ...(text0.match(WEEKS_THEN_TOTAL) ?? []),
          ]
        : [];
    if (
      ((ranges.length >= 2 && amounts.length >= 2) ||
        (cumulative.length >= 2 && ranges.length === 0) ||
        cumulative.length >= 3) &&
      !hasTiers &&
      item.priceIsFrom !== true
    ) {
      out.push(
        issue(
          "error",
          "ladder-not-structured",
          `${path}.priceTiers`,
          `The price text publishes a price ladder (${(ranges.length > 0 ? ranges : cumulative).slice(0, 3).join(", ")}...) but the course stores one exact price and no tiers; store the tiers or mark the price "from".`,
        ),
      );
    }
    if (
      item.enrolmentFeeMinor === null ||
      item.enrolmentFeeMinor === undefined
    ) {
      const m = text0.match(ENROLMENT_FEE_IN_TEXT);
      if (m) {
        out.push(
          issue(
            "error",
            "enrolment-fee-in-text-not-stored",
            `${path}.enrolmentFeeMinor`,
            `The course's own text states a fee ("${m[0].trim().slice(0, 70)}") but enrolmentFeeMinor is empty.`,
          ),
        );
      }
    }
  }
  if (typeof unit === "string" && !IMPORTABLE_UNITS.has(unit)) {
    out.push(
      issue(
        "error",
        "unit-not-importable",
        `${path}.priceUnit`,
        `${unit} has no value in the database price-unit enum (per_week, per_course, per_night), so this price cannot be stored as published.`,
      ),
    );
  }
  if (item.currencyInferred === true || item.priceUnitInferred === true) {
    out.push(
      issue(
        "warning",
        "inferred-price-basis",
        path,
        "The currency or unit was inferred by the researcher, not printed on the page.",
      ),
    );
  }
  const text = [item.priceCovers, item.priceNote, item.promotion]
    .filter((x) => typeof x === "string")
    .join(" ");
  if (PROMOTION_WORDS.test(text)) {
    out.push(
      issue(
        "warning",
        "promotional-price",
        path,
        "The price text mentions a promotion or discount; confirm the stored figure is the list price.",
      ),
    );
  }
  if (item.priceIsFrom === true && Array.isArray(item.priceTiers)) {
    const tiers = item.priceTiers
      .map((x) => (x as Loose).priceMinor)
      .filter((x): x is number => typeof x === "number");
    if (tiers.length > 0 && amount > Math.min(...tiers)) {
      out.push(
        issue(
          "error",
          "from-price-not-lowest",
          `${path}.priceAmountMinor`,
          `Marked "from" but ${amount} is not the lowest of its own tiers (${Math.min(...tiers)}); a "from" display would overstate the minimum.`,
        ),
      );
    }
  }
  const currency = item.currency;
  if (typeof currency === "string" && country && LOCAL_CURRENCY[country]) {
    if (currency !== LOCAL_CURRENCY[country] && currency !== "USD") {
      out.push(
        issue(
          "warning",
          "currency-unexpected",
          `${path}.currency`,
          `${currency} is unusual for a school in ${country.toUpperCase()} (expected ${LOCAL_CURRENCY[country]} or USD).`,
        ),
      );
    }
  }
}

/** A flagged course must carry its reason, no newer year, no stated year, and a re-read within 60 days. */
export const FEE_YEAR_UNSTATED_MAX_AGE_DAYS = 60;
/** A reason that admits it did not look at everything. */
const FLAG_REASON_ADMISSION =
  /\b(?:not read|skipped|unread|did not open|not opened|unable|unchecked)\b/i;
/** Words that mean the price depends on something the page does not pin down. */
const FLAG_TEXT_QUALIFIER =
  /\b(?:season(?:al)?|effective|valid|may vary|vary|region(?:al)?)\b/i;
/** A year in the reason other than a footer copyright year and the re-read date. */
function reasonHasOtherYear(reason: string, checkedOn: unknown): boolean {
  let text = reason;
  if (typeof checkedOn === "string") text = text.split(checkedOn).join(" ");
  text = text.replace(/(?:©|\(c\)|copyright)[^0-9]{0,30}20\d\d/gi, " ");
  return /\b20[2-3]\d\b/.test(text);
}
function checkFeeYearUnstated(item: Loose, path: string, out: Issue[]): void {
  const reason = item.feeYearUnstatedReason;
  if (typeof reason !== "string" || reason.trim() === "") {
    out.push(
      issue(
        "error",
        "fee-year-unstated-without-reason",
        `${path}.feeYearUnstatedReason`,
        "feeYearUnstated needs a reason that says what the full re-read of the page found (no year, season or date range, one price table, no second table or tab).",
      ),
    );
  }
  if (typeof item.newerFeeYear === "number") {
    out.push(
      issue(
        "error",
        "fee-year-unstated-with-newer-year",
        `${path}.newerFeeYear`,
        "A page that publishes a newer fee year states years; feeYearUnstated cannot apply.",
      ),
    );
  }
  if (typeof item.feeYear === "number") {
    out.push(
      issue(
        "error",
        "fee-year-unstated-with-fee-year",
        `${path}.feeYear`,
        "feeYear and feeYearUnstated contradict each other; a course has one or the other.",
      ),
    );
  }
  const ownText = [item.priceCovers, item.priceNote]
    .filter((x) => typeof x === "string")
    .join(" ");
  if (/\b20[2-3]\d\b/.test(ownText)) {
    out.push(
      issue(
        "error",
        "fee-year-unstated-with-year-in-text",
        `${path}.priceCovers`,
        "The course's own price text contains a year, so the page does state one; feeYearUnstated cannot apply.",
      ),
    );
  }
  if (
    typeof reason === "string" &&
    reason.trim() !== "" &&
    (!/full page and linked sheets re-read/i.test(reason) ||
      FLAG_REASON_ADMISSION.test(reason) ||
      reasonHasOtherYear(reason, item.feeYearUnstatedCheckedOn))
  ) {
    out.push(
      issue(
        "error",
        "fee-year-unstated-reason-malformed",
        `${path}.feeYearUnstatedReason`,
        "The reason must say 'full page and linked sheets re-read' and must not admit that anything was 'not read'.",
      ),
    );
  }
  if (FLAG_TEXT_QUALIFIER.test(ownText)) {
    out.push(
      issue(
        "error",
        "fee-year-unstated-with-qualifier-in-text",
        `${path}.priceCovers`,
        "The course's own price text mentions a season, validity, effective date, region or that prices may vary, so the page is not a single undated price; feeYearUnstated cannot apply.",
      ),
    );
  }
  const on = item.feeYearUnstatedCheckedOn;
  const today = new Date().toISOString().slice(0, 10);
  const age =
    typeof on === "string" && isRealDate(on)
      ? (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${on}T00:00:00Z`)) /
        86_400_000
      : null;
  if (age === null || age < 0 || age > FEE_YEAR_UNSTATED_MAX_AGE_DAYS) {
    out.push(
      issue(
        "error",
        "fee-year-unstated-stale",
        `${path}.feeYearUnstatedCheckedOn`,
        `feeYearUnstated needs a full re-read of the page within the last ${FEE_YEAR_UNSTATED_MAX_AGE_DAYS} days (a real date, not in the future); got ${String(on ?? "none")}.`,
      ),
    );
  }
}

function checkFeeYear(
  item: Loose,
  path: string,
  rowYear: number | null,
  out: Issue[],
  isCourse = false,
): void {
  if (item.feeYearUnstated === true) checkFeeYearUnstated(item, path, out);
  const year = item.feeYear;
  if (typeof year !== "number") {
    if (typeof item.newerFeeYear === "number") {
      out.push(
        issue(
          "error",
          "newer-fee-year-without-fee-year",
          `${path}.feeYear`,
          "A newer fee year is recorded but the year of the stored fee is not.",
        ),
      );
    }
    if (
      item.feeYearUnstated !== true &&
      isCourse &&
      Number.isInteger(item.priceAmountMinor)
    ) {
      out.push(
        issue(
          "error",
          "fee-year-missing",
          `${path}.feeYear`,
          "A priced course needs the year its fee belongs to (feeYear), read from the school's page.",
        ),
      );
    }
    return;
  }
  if (typeof item.newerFeeYear === "number" && item.newerFeeYear > year) {
    out.push(
      issue(
        "error",
        "newer-fees-published",
        `${path}.feeYear`,
        `The stored fee is the ${year} one but the page also publishes ${item.newerFeeYear} fees, so the stored fee is superseded; re-read the newer list.`,
      ),
    );
  }
  if (typeof item.newerFeeYear !== "number") {
    // The note itself prints a figure for the year after the stored one ("AUD 630 in 2026 and AUD 655 in
    // 2027", "2027: A$660"): the stored fee is the older of two, whether or not newerFeeYear was set.
    // Limit: it reads figures next to a year in the note; a newer fee that is only in a table is not seen.
    const next = String(year + 1);
    const note = [item.priceCovers, item.priceNote]
      .filter((x) => typeof x === "string")
      .join(" ");
    const amountThenYear = new RegExp(
      `${CUR}\\s?\\d[\\d,.]*(?:\\s*(?:a|per)\\s*(?:week|course|block|month)|\\s*/\\s*week)?\\s*\\(?(?:in|for|is|=)?\\s*${next}\\b`,
      "i",
    );
    const yearThenAmount = new RegExp(
      `\\b${next}\\b(?:\\s*:\\s*[A-Za-z]{0,3}|\\s+(?:fees?|tuition|price|rate|list|table)\\b[^.;()]{0,15}?)${CUR}\\s?\\d`,
      "i",
    );
    if (amountThenYear.test(note) || yearThenAmount.test(note)) {
      out.push(
        issue(
          "error",
          "newer-fees-published",
          `${path}.feeYear`,
          `The stored fee is the ${year} one but its own note prints a ${next} fee, so the stored fee is superseded; store the ${next} fee with its year, or say why not.`,
        ),
      );
    }
  }
  if (rowYear !== null && year > rowYear + 1) {
    out.push(
      issue(
        "error",
        "fee-year-future",
        `${path}.feeYear`,
        `The fee year ${year} is more than a year after the year the row was checked (${rowYear}); a price list is not published that far ahead.`,
      ),
    );
  }
  if (rowYear !== null && year < rowYear) {
    out.push(
      issue(
        "error",
        "fee-year-stale",
        `${path}.feeYear`,
        `The stored fee is for ${year}, older than the year the row was checked (${rowYear}).`,
      ),
    );
  }
}

export function validateRow(row: unknown): Issue[] {
  const out: Issue[] = [];
  const parsed = RowSchema.safeParse(row);
  if (!parsed.success) {
    for (const z of parsed.error.issues) {
      const path = z.path.join(".") || "(row)";
      if (/^accreditationEntries\.\d+\.sourceUrl$/.test(path)) {
        out.push(
          issue(
            "error",
            "accreditation-source-missing",
            path,
            "This accreditation or registration entry has no source page; the merge never invents one.",
          ),
        );
      } else {
        out.push(issue("error", "schema", path, z.message));
      }
    }
  }
  const r = asRecord(row);
  const country = typeof r.country === "string" ? r.country : null;
  const rowYear =
    typeof r.checkedOn === "string" && /^\d{4}/.test(r.checkedOn)
      ? Number(r.checkedOn.slice(0, 4))
      : null;

  const today = new Date().toISOString().slice(0, 10);
  const future = (path: string, value: unknown): void => {
    if (typeof value === "string" && isRealDate(value) && value > today)
      out.push(
        issue(
          "error",
          "checked-on-future",
          path,
          `${value} is after today (${today}); a check date cannot be in the future.`,
        ),
      );
  };
  const oldest = new Date(Date.now() - 548 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const old = (path: string, value: unknown): void => {
    if (typeof value === "string" && isRealDate(value) && value < oldest)
      out.push(
        issue(
          "error",
          "checked-on-old",
          path,
          `${value} is more than 18 months before today (${today}); the facts need checking again.`,
        ),
      );
  };
  future("checkedOn", r.checkedOn);
  old("checkedOn", r.checkedOn);
  asArray(r.courses).forEach((c, i) =>
    old(`courses.${i}.checkedOn`, c.checkedOn),
  );
  asArray(r.accommodation).forEach((a, i) =>
    old(`accommodation.${i}.checkedOn`, a.checkedOn),
  );
  asArray(r.accreditationEntries).forEach((e, i) =>
    old(`accreditationEntries.${i}.checkedOn`, e.checkedOn),
  );
  asArray(r.accreditations).forEach((e, i) =>
    old(`accreditations.${i}.checkedOn`, e.checkedOn),
  );
  asArray(r.courses).forEach((c, i) =>
    future(`courses.${i}.checkedOn`, c.checkedOn),
  );
  asArray(r.accommodation).forEach((a, i) =>
    future(`accommodation.${i}.checkedOn`, a.checkedOn),
  );
  asArray(r.accreditationEntries).forEach((e, i) =>
    future(`accreditationEntries.${i}.checkedOn`, e.checkedOn),
  );
  asArray(r.accreditations).forEach((e, i) =>
    future(`accreditations.${i}.checkedOn`, e.checkedOn),
  );

  if (!r.city || !r.country) {
    out.push(
      issue(
        "error",
        "unplaceable",
        "city/country",
        "Needs a city and a country before it can be placed on a map or in a search.",
      ),
    );
  }

  if (typeof r.websiteUrl === "string" && !isHttps(r.websiteUrl)) {
    out.push(
      issue(
        "error",
        "source-not-https",
        "websiteUrl",
        `Website is not https: ${r.websiteUrl}`,
      ),
    );
  }
  const host = hostOf(r.websiteUrl);
  if (
    host &&
    REGISTRY_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
  ) {
    out.push(
      issue(
        "error",
        "website-is-registry",
        "websiteUrl",
        `${host} is an accreditor or register, not the school's own site.`,
      ),
    );
  }
  (Array.isArray(r.sourceUrls) ? r.sourceUrls : []).forEach((u, i) => {
    if (typeof u === "string" && !isHttps(u))
      out.push(
        issue(
          "error",
          "source-not-https",
          `sourceUrls.${i}`,
          `Not https: ${u}`,
        ),
      );
  });

  const conf = asRecord(r.confidence);
  if (!String(conf.identity ?? "").startsWith("VERIFIED")) {
    out.push(
      issue(
        "error",
        "identity-unverified",
        "confidence.identity",
        "The school's identity was not marked VERIFIED.",
      ),
    );
  }
  const fetchNote = String(r.officialSiteFetch ?? "");
  if (/^(BLOCKED|UNREACHABLE)|not opened/i.test(fetchNote)) {
    out.push(
      issue(
        "error",
        "own-site-unverified",
        "officialSiteFetch",
        `The school's own site could not be read, so its facts are not checked against it: ${fetchNote.slice(0, 120)}`,
      ),
    );
  }
  const blocked = blockedReason(r);
  if (blocked) out.push(issue("error", "blocked-school", "(row)", blocked));

  const searchPage = (path: string, url: unknown): void => {
    if (isSearchPage(url))
      out.push(
        issue(
          "error",
          "source-is-search-page",
          path,
          `A search-engine results page is not a source: ${String(url).slice(0, 90)}`,
        ),
      );
  };
  searchPage("websiteUrl", r.websiteUrl);
  (Array.isArray(r.sourceUrls) ? r.sourceUrls : []).forEach((u, i) =>
    searchPage(`sourceUrls.${i}`, u),
  );
  asArray(r.courses).forEach((c, i) =>
    searchPage(`courses.${i}.sourceUrl`, c.sourceUrl),
  );
  asArray(r.accommodation).forEach((a, i) =>
    searchPage(`accommodation.${i}.sourceUrl`, a.sourceUrl),
  );
  asArray(r.accreditationEntries).forEach((e, i) => {
    searchPage(`accreditationEntries.${i}.sourceUrl`, e.sourceUrl);
    searchPage(`accreditationEntries.${i}.registerUrl`, e.registerUrl);
  });

  if (typeof r.summaryEn === "string" && RANKING_SUMMARY.test(r.summaryEn)) {
    out.push(
      issue(
        "error",
        "ranking-claim",
        "summaryEn",
        `The summary must not carry ranking or superlative wording: "${r.summaryEn.slice(0, 90)}"`,
      ),
    );
  }

  asArray(r.courses).forEach((c, i) => {
    const path = `courses.${i}`;
    if (c.enrolmentFeeMinor === 0) {
      out.push(
        issue(
          "error",
          "enrolment-fee-zero",
          `${path}.enrolmentFeeMinor`,
          "An enrolment fee of 0 means the school states there is none; a fee the page does not show must be null, so the catalogue can say 'not published'.",
        ),
      );
    }
    checkFeeYear(c, path, rowYear, out, true);
    if (c.courseType === null || c.courseType === undefined) {
      out.push(
        issue(
          "error",
          "course-type-missing",
          `${path}.courseType`,
          `"${String(c.title ?? "")}" has no course type; the database requires one.`,
        ),
      );
    }
    if (typeof c.sourceUrl === "string" && !isHttps(c.sourceUrl)) {
      out.push(
        issue(
          "error",
          "source-not-https",
          `${path}.sourceUrl`,
          `Not https: ${c.sourceUrl}`,
        ),
      );
    }
    checkPrice(c, path, country, true, out);
  });
  const priced = asArray(r.courses)
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => Number.isInteger(c.priceAmountMinor));
  if (priced.length > 1) {
    for (const { c, i } of priced) {
      if (c.feeYearUnstated === true)
        out.push(
          issue(
            "error",
            "fee-year-unstated-multiple-tables",
            `courses.${i}.feeYearUnstated`,
            "feeYearUnstated is only for a row with a single price table or line; this row prices several courses.",
          ),
        );
    }
  }
  asArray(r.courses).forEach((c, i) => {
    if (typeof c.title === "string" && RANKING_SUMMARY.test(c.title))
      out.push(
        issue(
          "error",
          "ranking-claim",
          `courses.${i}.title`,
          `A course title must not carry ranking or superlative wording: "${c.title.slice(0, 90)}"`,
        ),
      );
  });
  const allEnrolments = priced.some(({ c }) =>
    ALL_ENROLMENTS_FEE.test(
      [c.priceCovers, c.priceNote]
        .filter((x) => typeof x === "string")
        .join(" "),
    ),
  );
  if (allEnrolments) {
    for (const { c, i } of priced) {
      if (c.enrolmentFeeMinor === null || c.enrolmentFeeMinor === undefined) {
        out.push(
          issue(
            "error",
            "enrolment-fee-not-on-all-courses",
            `courses.${i}.enrolmentFeeMinor`,
            "Another course on this row states an enrolment fee that applies to all enrolments, so this priced course must store it too.",
          ),
        );
      }
    }
  }
  // An accommodation price comes from a list of its own year; it must be the list the courses were priced from.
  const courseYears = new Set(
    asArray(r.courses)
      .filter((c) => Number.isInteger(c.priceAmountMinor))
      .map((c) => c.feeYear)
      .filter((y): y is number => typeof y === "number"),
  );
  asArray(r.accommodation).forEach((a, i) => {
    const path = `accommodation.${i}`;
    checkFeeYear(a, path, rowYear, out);
    if (courseYears.size > 0 && Number.isInteger(a.priceAmountMinor)) {
      const years = [...courseYears].sort().join(" or ");
      if (typeof a.feeYear !== "number") {
        out.push(
          issue(
            "error",
            "accommodation-fee-year-missing",
            `${path}.feeYear`,
            `A priced accommodation item needs the year of the list it was read from (courses are the ${years} list); a price with no year can be a stale one.`,
          ),
        );
      } else if (!courseYears.has(a.feeYear)) {
        out.push(
          issue(
            "error",
            "accommodation-fee-year-mismatch",
            `${path}.feeYear`,
            `This accommodation price is the ${a.feeYear} one but the courses are the ${years} list; re-read the ${years} accommodation prices or leave the price empty.`,
          ),
        );
      }
    }
    if (typeof a.sourceUrl === "string" && !isHttps(a.sourceUrl)) {
      out.push(
        issue(
          "error",
          "source-not-https",
          `${path}.sourceUrl`,
          `Not https: ${a.sourceUrl}`,
        ),
      );
    }
    checkPrice(a, path, country, false, out);
  });

  const entries = asArray(r.accreditationEntries);
  entries.forEach((e, i) => {
    const path = `accreditationEntries.${i}`;
    for (const f of ["sourceUrl", "registerUrl"] as const) {
      if (typeof e[f] === "string" && !isHttps(e[f]))
        out.push(
          issue(
            "error",
            "source-not-https",
            `${path}.${f}`,
            `Not https: ${e[f]}`,
          ),
        );
    }
    if (e.kind === "claim") {
      if (
        OFFICIAL_LABEL.test(String(e.body ?? "")) ||
        OFFICIAL_LABEL.test(String(e.label ?? ""))
      ) {
        out.push(
          issue(
            "error",
            "claim-labelled-official",
            path,
            `A school's claim must not be labelled official or state-recognised: "${String(e.body)}"`,
          ),
        );
      }
      if (e.confidence === "VERIFIED") {
        out.push(
          issue(
            "error",
            "claim-marked-verified",
            path,
            "A claim that was checked on the accreditor's register is a `verified` entry, not a `claim`.",
          ),
        );
      }
    }
    if (e.kind === "verified") {
      const shows =
        typeof e.registerShows === "string" &&
        e.registerShows.trim().length > 0;
      if (!isHttps(e.registerUrl) || !shows || e.confidence !== "VERIFIED") {
        out.push(
          issue(
            "error",
            "verified-without-evidence",
            path,
            "A `verified` entry needs the register URL, what the register shows, and VERIFIED confidence.",
          ),
        );
      }
    }
  });
  asArray(r.accreditations).forEach((a, i) => {
    const path = `accreditations.${i}`;
    if (a.kind === "claim_unverified") {
      for (const f of [
        "body",
        "registerShows",
        "registerShowsOriginal",
        "claimText",
        "label",
      ]) {
        const v = a[f];
        if (typeof v === "string" && RANKING_WORDS.test(v)) {
          out.push(
            issue(
              "error",
              "ranking-claim",
              `${path}.${f}`,
              `A school's claim must not carry ranking or superlative wording into the catalogue: "${v.slice(0, 90)}"`,
            ),
          );
        }
        if (typeof v === "string" && OFFICIAL_LABEL.test(v)) {
          out.push(
            issue(
              "error",
              "claim-labelled-official",
              `${path}.${f}`,
              `A school's claim must not be labelled official or state-recognised: "${v.slice(0, 90)}"`,
            ),
          );
        }
      }
    }
    if (a.kind === "registration" && !isHttps(a.registerUrl)) {
      out.push(
        issue(
          "error",
          "registration-without-register",
          `${path}.registerUrl`,
          "A registration is only a registration where the register it was read on is cited; without that URL it is a claim.",
        ),
      );
    }
    if (
      a.kind === "quality" &&
      (!isHttps(a.registerUrl) ||
        typeof a.checkedOn !== "string" ||
        a.checkedOn === "")
    ) {
      out.push(
        issue(
          "error",
          "quality-without-evidence",
          path,
          "A quality accreditation needs the register URL and the date it was checked.",
        ),
      );
    }
  });
  if (
    !entries.some((e) => e.kind === "verified" || e.kind === "registration")
  ) {
    out.push(
      issue(
        "warning",
        "no-accreditation-evidence",
        "accreditationEntries",
        "No accreditation or registration is evidenced on an accreditor's register; only school claims, if any.",
      ),
    );
  }

  return out;
}

// ---------------------------------------------------------------------------
// Dataset validation
// ---------------------------------------------------------------------------

/** Per-row issues (own rules plus the rules that need to see other rows), keyed by slug. */
export function collectIssues(rows: unknown[]): Map<string, Issue[]> {
  const result = new Map<string, Issue[]>();
  const records = rows.map(asRecord);
  for (const r of records) result.set(String(r.slug), validateRow(r));

  const byHostCity = new Map<string, Loose[]>();
  const byHost = new Map<string, Loose[]>();
  for (const r of records) {
    const host = hostOf(r.websiteUrl);
    if (!host) continue;
    const key = `${host}|${String(r.country ?? "")}|${normaliseCity(r.city)}`;
    byHostCity.set(key, [...(byHostCity.get(key) ?? []), r]);
    byHost.set(host, [...(byHost.get(host) ?? []), r]);
  }
  for (const group of byHostCity.values()) {
    if (group.length < 2) continue;
    for (const r of group) {
      const others = group.filter((o) => o !== r).map((o) => String(o.slug));
      result
        .get(String(r.slug))
        ?.push(
          issue(
            "error",
            "duplicate-school",
            "websiteUrl",
            `Same website and city as ${others.join(", ")}.`,
          ),
        );
    }
  }
  for (const [host, group] of byHost) {
    if (
      group.length < 2 ||
      REGISTRY_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
    )
      continue;
    const years = new Set(
      group.map((r) => r.yearFounded).filter((y) => typeof y === "number"),
    );
    if (years.size < 2) continue;
    for (const r of group) {
      if (typeof r.yearFounded !== "number") continue;
      result
        .get(String(r.slug))
        ?.push(
          issue(
            "error",
            "batches-disagree",
            "yearFounded",
            `Rows sharing ${host} give different founding years (${[...years].sort().join(" vs ")}); check which is stated on the school's site.`,
          ),
        );
    }
  }
  // Campuses of one school that carry the very same priced courses are a copy of one price list,
  // not independent facts about each campus.
  const signature = (r: Loose): string =>
    asArray(r.courses)
      .filter((c) => Number.isInteger(c.priceAmountMinor))
      .map(
        (c) =>
          `${String(c.title)}|${String(c.priceAmountMinor)}|${String(c.priceUnit)}`,
      )
      .sort()
      .join(";");
  for (const group of byHost.values()) {
    const bySignature = new Map<string, Loose[]>();
    for (const r of group) {
      const key = signature(r);
      if (key !== "")
        bySignature.set(key, [...(bySignature.get(key) ?? []), r]);
    }
    for (const same of bySignature.values()) {
      if (same.length < 2) continue;
      for (const r of same) {
        const others = same.filter((o) => o !== r).map((o) => String(o.slug));
        result
          .get(String(r.slug))
          ?.push(
            issue(
              "warning",
              "campus-clone",
              "courses",
              `Same priced courses as ${others.join(", ")}: one price list copied to several campuses; confirm each campus really charges it.`,
            ),
          );
      }
    }
  }
  return result;
}

export type CountryCounts = Record<
  string,
  Record<LoadStatus | "total", number>
>;

export function countByCountry(rows: unknown[]): CountryCounts {
  const counts: CountryCounts = {};
  for (const raw of rows) {
    const r = asRecord(raw);
    const country = typeof r.country === "string" ? r.country : "(none)";
    counts[country] ??= {
      total: 0,
      ready: 0,
      "needs-review": 0,
      "waiting-for-price-list": 0,
      excluded: 0,
    };
    counts[country].total += 1;
    const status = r.loadStatus as LoadStatus;
    if (LOAD_STATUSES.includes(status)) counts[country][status] += 1;
  }
  return counts;
}

export interface DatasetReport {
  issues: Map<string, Issue[]>;
  violations: string[];
  counts: CountryCounts;
}

/**
 * Wording from how we keep the catalogue, not from how a parent reads a fee: a note shown to a parent must
 * say what is included, what is extra and when it applies. Matched as phrases ("stored here", "held in the
 * data", "this row", "the field", "did not extract", "not read", field and code names), not as bare words,
 * so ordinary text ("stored luggage", "sports fields", "data protection fee") passes. Limit: it is a list of
 * phrases; a new way of talking about our records is not caught until it is added.
 */
const EDITOR_WORDS = new RegExp(
  [
    // Code and process words that never belong in a parent's note.
    "\\b(?:importer|priceNote|priceCovers|dataset|inferred)\\b",
    "\\bextract(?:ed|ion|s)?\\b",
    "\\bnot read\\b",
    "\\ba convention\\b",
    // Phrases that talk about our records, not the school's fees.
    "\\b(?:is|are|was|were)\\s+stored\\b",
    "\\bstored\\s+(?:here|as|in)\\b",
    "\\b(?:prices?|fees?|amounts?|figures?)\\s+stored\\b",
    "\\bthe stored\\b",
    "\\bheld in (?:the |our )?(?:data|dataset|catalogue|database)\\b",
    "\\b(?:in|from) the data\\b",
    "\\bour data\\b",
    "\\b(?:the|this|that|each)\\s+(?:[A-Za-z-]+\\s+)?(?:row|field)\\b",
    "\\b(?:the|these|those)\\s+(?:[A-Za-z-]+\\s+)?(?:rows|fields)\\b",
    "\\bfields?\\s+stored\\b",
    "\\b(?:prices?|fees?|amounts?|figures?)\\b[^.;]{0,30}\\brecorded\\b",
    "\\bnot recorded\\b",
  ].join("|"),
  "gi",
);
export function editorWordProblems(row: Loose): string[] {
  const out: string[] = [];
  const check = (where: string, text: unknown) => {
    if (typeof text !== "string") return;
    const hits = [
      ...new Set(
        [...text.matchAll(EDITOR_WORDS)].map((m) => m[0].toLowerCase()),
      ),
    ];
    if (hits.length)
      out.push(
        `${where} uses editor word(s) ${hits.map((h) => `"${h}"`).join(", ")}: write it in plain parent language`,
      );
  };
  check("summaryEn", row.summaryEn);
  check("descriptionEn", row.descriptionEn);
  for (const kind of ["courses", "accommodation"] as const) {
    const items = Array.isArray(row[kind]) ? (row[kind] as Loose[]) : [];
    items.forEach((item, i) => {
      check(`${kind}.${i}.priceCovers`, item?.priceCovers);
      check(`${kind}.${i}.intakeNote`, item?.intakeNote);
    });
  }
  return out;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};
const MONTH = "[A-Za-z]{3,9}";
function periodIso(y: string, m: string, d: string): string | null {
  const month = MONTH_INDEX[m.slice(0, 3).toLowerCase()];
  if (!month || !/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(m))
    return null;
  return `${y}-${String(month).padStart(2, "0")}-${d.padStart(2, "0")}`;
}
/**
 * A price note that says it applies, is available or is valid for a period whose end date is before the
 * day the row was checked: a parent must not see a past period as a current price. Reads "D Mon to D Mon
 * YYYY", "D Mon - D Mon YYYY", "Mon D-Mon D, YYYY" and "valid until D Month YYYY" in a sentence that
 * also says applies/available/valid/only. Limits: it judges against the row's own checkedOn, not today,
 * so a period that ends after the check is not caught later; wording outside these shapes is not read; an item with no price shown is skipped, so it can explain that its period has ended.
 */
export function expiredPeriodProblems(row: Loose): string[] {
  const asOf = typeof row.checkedOn === "string" ? row.checkedOn : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return [];
  const out: string[] = [];
  const ends = (segment: string): string[] => {
    const found: string[] = [];
    const patterns: [RegExp, (m: RegExpMatchArray) => string | null][] = [
      [
        new RegExp(
          `(\\d{1,2})\\s+(${MONTH})\\.?\\s*(?:\\d{4})?\\s*(?:to|-|–|—|until|through)\\s*(\\d{1,2})\\s+(${MONTH})\\.?,?\\s+(\\d{4})`,
          "gi",
        ),
        (m) => periodIso(m[5]!, m[4]!, m[3]!),
      ],
      [
        new RegExp(
          `(${MONTH})\\.?\\s+(\\d{1,2})\\s*(?:to|-|–|—)\\s*(${MONTH})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})`,
          "gi",
        ),
        (m) => periodIso(m[5]!, m[3]!, m[4]!),
      ],
      [
        new RegExp(
          `\\b(?:until|through)\\s+(\\d{1,2})\\s+(${MONTH})\\.?\\s+(\\d{4})`,
          "gi",
        ),
        (m) => periodIso(m[3]!, m[2]!, m[1]!),
      ],
    ];
    for (const [re, toIso] of patterns)
      for (const m of segment.matchAll(re)) {
        const iso = toIso(m);
        if (iso) found.push(iso);
      }
    return found;
  };
  for (const kind of ["courses", "accommodation"] as const) {
    const items = Array.isArray(row[kind]) ? (row[kind] as Loose[]) : [];
    items.forEach((item, i) => {
      // An item with no price shown may explain that its period has ended.
      if (!Number.isInteger(item?.priceAmountMinor)) return;
      const text =
        typeof item?.priceCovers === "string" ? item.priceCovers : "";
      for (const segment of text.split(/[.;]\s|\n/)) {
        if (!/\b(?:applies|applicable|available|valid|only)\b/i.test(segment))
          continue;
        const dates = ends(segment);
        if (dates.length === 0) continue;
        const last = dates.sort().at(-1)!;
        if (last < asOf)
          out.push(
            `${kind}.${i}.priceCovers applies to a period that ended on ${last}, before the row was checked on ${asOf}: ${segment.trim().slice(0, 80)}`,
          );
      }
    });
  }
  return out;
}

/** Arabic claim words and the English words that must be in the English summary for them to stand. */
const NOT_AR = "(?<![\\u0600-\\u06FF])";
const AR_END = "(?![\\u0600-\\u06FF])";
const AR_CLAIM_WORDS: [RegExp, RegExp, string][] = [
  [/رسمي/, /official/i, "official"],
  [
    /معتمد|اعتماد|اعتُمد/,
    /accredit|approved|recogni[sz]|certified|endorse/i,
    "accredited",
  ],
  [/أفضل/, /\b(?:best|better|top)\b/i, "best"],
  [/رائد/, /\b(?:leading|pioneer\w*|premier|top)\b/i, "leading"],
  [
    new RegExp(`${NOT_AR}(?:ال)?أول(?:ى)?${AR_END}`),
    /\b(?:first|leading|top|premier)\b/i,
    "first",
  ],
  [/مضمون|ضمان/, /guarantee/i, "guarantee"],
];

/**
 * The Arabic summary of a row that will be loaded: present, Arabic (Latin names are allowed, a Latin copy is not),
 * in Western digits, and carrying exactly the numbers of the English line it was translated from.
 */
export function summaryArProblems(row: Loose): string[] {
  return arabicLineProblems(row.summaryAr, row.summaryEn, "summaryAr");
}

/** The same checks for any Arabic line and the English line it was translated from; `field` names it in messages. */
export function arabicLineProblems(
  arValue: unknown,
  enValue: unknown,
  field: string,
): string[] {
  const ar = typeof arValue === "string" ? arValue.trim() : "";
  if (ar === "") return [`${field} is missing or empty`];
  const problems: string[] = [];
  const arabic = (ar.match(/[\u0600-\u06FF]/g) ?? []).length;
  const latin = (ar.match(/[A-Za-z]/g) ?? []).length;
  if (arabic === 0 || arabic < latin)
    problems.push(
      `${field} is not Arabic (a Latin copy, or mostly Latin: names may stay Latin, the sentence may not)`,
    );
  if (/[\u0660-\u0669\u06F0-\u06F9]/.test(ar))
    problems.push(
      `${field} uses Arabic-Indic digits; numbers must be Western digits`,
    );
  if (/[\u066B\u066C]/.test(ar))
    problems.push(
      `${field} uses an Arabic decimal or thousands sign; write a Western "." or ","`,
    );
  // Whole numbers as written ("2.5" and "1,200" are one number each), compared as a multiset.
  // Their order is left to the native read: "6 weeks, 20 hours" and "20 weeks, 6 hours" compare equal.
  const nums = (t: string) =>
    (
      t
        .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
        .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
        .match(/\d+(?:[.,]\d+)*/g) ?? []
    )
      .sort()
      .join(" ");
  const en = typeof enValue === "string" ? enValue : "";
  if (nums(ar) !== nums(en))
    problems.push(
      `${field} numbers (${nums(ar) || "none"}) differ from the English text (${nums(en) || "none"})`,
    );
  // An English phrase with a hyphen between letters ("Pre-sessional") or a quoted English title breaks
  // and mirrors when the Arabic line wraps: describe it in Arabic. Names and numeric ranges ("277-281") stay.
  const latinRuns = [...ar.matchAll(/\u2068([^\u2069]*)\u2069/g)].map(
    (m) => m[1]!,
  );
  if (
    latinRuns.some((run) =>
      /\p{Script=Latin}[-\u2010-\u2015]\p{Script=Latin}/u.test(run),
    )
  )
    problems.push(
      `${field} has an English phrase with a hyphen inside the Arabic text: describe it in Arabic`,
    );
  if (
    /['"“«]\s*\u2068[^\u2069]*[A-Za-z]+\s+[A-Za-z]+\s+[A-Za-z]+[^\u2069]*\u2069\s*['"”»]/.test(
      ar,
    )
  )
    problems.push(
      `${field} has a quoted English phrase inside the Arabic text: describe it in Arabic`,
    );
  for (const [arabicWord, englishWord, label] of AR_CLAIM_WORDS)
    if (arabicWord.test(ar) && !englishWord.test(en))
      problems.push(
        `${field} has a claim word (${label}) that the English summary does not make`,
      );
  return problems;
}

const DESCRIPTION_FIELDS = [
  "descriptionEn",
  "descriptionAr",
  "descriptionArStatus",
  "descriptionCheckedOn",
  "descriptionSourceUrls",
] as const;

/** The Status values of docs/catalogue/ARABIC_REVIEW.md: what a story's Arabic may say about its native read. */
export const DESCRIPTION_AR_STATUSES: readonly string[] = [
  "awaiting native read",
  "machine-drafted, needs native read",
  "OK",
  "edited",
];
/** Research started in 2026; an earlier date is a typo. */
const DESCRIPTION_EARLIEST = "2026-01-01";

/**
 * The About story of a row (descriptionEn/Ar and the three fields that say where it comes from).
 * A row without one is fine; a row with any of the five must have all five, in good shape:
 * a real, past ISO date, https sources on the school's own site, and Arabic that keeps every
 * Latin name inside U+2068..2069 isolates (balanced) and passes the Arabic line checks.
 * `today` is the UTC date: a researcher east of UTC late in the evening writes tomorrow's date and is
 * refused until UTC catches up (it fails safe).
 */
export function descriptionProblems(
  row: Loose,
  today: string = new Date().toISOString().slice(0, 10),
): string[] {
  const present = DESCRIPTION_FIELDS.filter(
    (k) => row[k] !== undefined && row[k] !== null,
  );
  if (present.length === 0) return [];
  const blank = (v: unknown) =>
    v === undefined ||
    v === null ||
    (typeof v === "string" && v.trim() === "") ||
    (Array.isArray(v) && v.length === 0);
  const missing = DESCRIPTION_FIELDS.filter((k) => blank(row[k]));
  if (missing.length > 0)
    return [
      `the About story must have all five description fields together; missing or empty: ${missing.join(", ")}`,
    ];
  const problems: string[] = [];
  const text = (k: (typeof DESCRIPTION_FIELDS)[number]) =>
    typeof row[k] === "string" ? (row[k] as string) : null;
  if (text("descriptionEn") === null)
    problems.push("descriptionEn is not text");
  if (text("descriptionArStatus") === null)
    problems.push("descriptionArStatus is not text");
  const ar = text("descriptionAr");
  if (ar === null) problems.push("descriptionAr is not text");
  else {
    problems.push(
      ...arabicLineProblems(ar, row.descriptionEn, "descriptionAr"),
    );
    let depth = 0;
    let balanced = true;
    let outside = "";
    for (const ch of ar) {
      if (ch === "⁨") depth += 1;
      else if (ch === "⁩") {
        depth -= 1;
        if (depth < 0) balanced = false;
      } else if (depth <= 0 && /\p{Script=Latin}/u.test(ch)) outside += ch;
    }
    if (depth !== 0) balanced = false;
    if (!balanced)
      problems.push(
        "descriptionAr has unbalanced isolates (U+2068 and U+2069 must pair up)",
      );
    if (/[‪-‮⁦⁧]/.test(ar))
      problems.push(
        "descriptionAr has a bidi control character (U+202A..202E, U+2066, U+2067); only balanced U+2068..2069 isolates are allowed",
      );
    if (outside !== "")
      problems.push(
        `descriptionAr has Latin letters outside U+2068..2069 isolates ("${outside.slice(0, 20)}"): wrap every Latin name`,
      );
  }
  const status = text("descriptionArStatus");
  if (status !== null && !DESCRIPTION_AR_STATUSES.includes(status))
    problems.push(
      `descriptionArStatus "${status}" is not one of: ${DESCRIPTION_AR_STATUSES.join("; ")}`,
    );
  const date = text("descriptionCheckedOn");
  if (
    date === null ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
  )
    problems.push("descriptionCheckedOn is not an ISO date (YYYY-MM-DD)");
  else if (date > today)
    problems.push(`descriptionCheckedOn ${date} is in the future`);
  else if (date < DESCRIPTION_EARLIEST)
    problems.push(
      `descriptionCheckedOn ${date} is before ${DESCRIPTION_EARLIEST}: the stories were researched in 2026`,
    );
  const siteHost = hostOf(row.websiteUrl);
  const urls = row.descriptionSourceUrls;
  if (!Array.isArray(urls))
    problems.push("descriptionSourceUrls is not a list");
  else
    for (const u of urls) {
      const host =
        typeof u === "string" && u.startsWith("https://") ? hostOf(u) : null;
      if (host !== null && /^https:\/\/[^/?#]*[@:]/.test(String(u)))
        problems.push(
          `descriptionSourceUrls entry ${String(u)} has a user name, password or port`,
        );
      else if (host === null)
        problems.push(
          `descriptionSourceUrls entry ${String(u)} is not an https address`,
        );
      else if (siteHost === null || host !== siteHost)
        problems.push(
          `descriptionSourceUrls entry ${String(u)} is not on the school's own site (${siteHost ?? "websiteUrl missing"})`,
        );
    }
  return problems;
}

export function validateDataset(rows: unknown[]): DatasetReport {
  const issues = collectIssues(rows);
  const violations: string[] = [];
  const slugs = new Set<string>();
  const ids = new Set<string>();

  for (const raw of rows) {
    const r = asRecord(raw);
    const slug = String(r.slug);
    if (slugs.has(slug)) violations.push(`duplicate slug: ${slug}`);
    slugs.add(slug);
    if (ids.has(String(r.id))) violations.push(`duplicate id: ${String(r.id)}`);
    ids.add(String(r.id));

    const status = r.loadStatus;
    if (!LOAD_STATUSES.includes(status as LoadStatus)) {
      violations.push(
        `${slug}: loadStatus is missing or not one of ${LOAD_STATUSES.join(", ")}`,
      );
      continue;
    }
    if (
      typeof r.loadStatusReason !== "string" ||
      r.loadStatusReason.trim() === ""
    ) {
      violations.push(
        `${slug}: loadStatus ${String(status)} has no loadStatusReason`,
      );
    }
    if (status !== "ready") continue;

    if (status === "ready")
      for (const problem of expiredPeriodProblems(r))
        violations.push(`${slug}: ${problem}`);
    if (status === "ready")
      for (const problem of editorWordProblems(r))
        violations.push(`${slug}: editor word: ${problem}`);
    if (
      status === "ready" &&
      (typeof r.summaryArStatus !== "string" || r.summaryArStatus.trim() === "")
    )
      violations.push(
        `${slug}: summaryArStatus is missing; a ready row must say whether its Arabic line has been read by a native speaker`,
      );
    for (const problem of summaryArProblems(r))
      violations.push(`${slug}: ${problem}`);
    for (const problem of descriptionProblems(r))
      violations.push(`${slug}: ${problem}`);
    const blocked = blockedReason(r);
    if (blocked)
      violations.push(
        `${slug}: loadStatus ready but the school is blocked/excluded (${blocked})`,
      );
    const errors = (issues.get(slug) ?? []).filter(
      (i) => i.severity === "error" && i.code !== "blocked-school",
    );
    if (errors.length > 0) {
      violations.push(
        `${slug}: loadStatus ready but the row has ${errors.length} error(s): ${[...new Set(errors.map((e) => e.code))].join(", ")}`,
      );
    }
    if (!hasPricedVerifiedCourse(r))
      violations.push(
        `${slug}: loadStatus ready but no priced, verified course`,
      );
  }
  return { issues, violations, counts: countByCountry(rows) };
}

// ---------------------------------------------------------------------------
// The importer's contract
// ---------------------------------------------------------------------------

/**
 * Run the importer's own parser (src/server/domain/catalogue-import)
 * over the whole file. Returns what would stop the importer: a wrong version, a
 * `ready` row it rejects, a `ready` row it would not load, or a city the file
 * does not declare.
 */
export function validateImporterContract(file: unknown): string[] {
  const parsed = parseCatalogueFile(file);
  const out = parsed.fileProblems.map((p) => `importer: file: ${p}`);
  for (const bad of parsed.invalid) {
    out.push(
      `${bad.slug}: importer rejects the row: ${bad.problems.join("; ")}`,
    );
  }
  const schools = asArray(asRecord(file).schools);
  const ready = schools.filter((r) => r.loadStatus === "ready");
  if (
    parsed.fileProblems.length === 0 &&
    parsed.rows.length + parsed.invalid.length !== ready.length
  ) {
    const loaded = new Set(parsed.rows.map((r) => r.slug));
    for (const r of ready) {
      if (
        !loaded.has(String(r.slug)) &&
        !parsed.invalid.some((i) => i.slug === r.slug)
      ) {
        out.push(`${String(r.slug)}: ready, but the importer would skip it`);
      }
    }
  }
  const countries = new Set(
    asArray(asRecord(file).countries).map((c) => c.code),
  );
  for (const row of parsed.rows) {
    if (!countries.has(row.countryCode))
      out.push(
        `${row.slug}: country "${row.countryCode}" is not in the file's countries block`,
      );
  }
  const declared = new Set(asArray(asRecord(file).cities).map((c) => c.slug));
  for (const row of parsed.rows) {
    if (!declared.has(row.citySlug))
      out.push(
        `${row.slug}: city "${row.citySlug}" is not in the file's cities block`,
      );
  }
  return out;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function printReport(report: DatasetReport, total: number): void {
  const lines: string[] = [`${total} rows`, ""];
  lines.push("country  total  ready  needs-review  waiting  excluded");
  for (const [country, c] of Object.entries(report.counts).sort()) {
    lines.push(
      `${country.padEnd(8)} ${String(c.total).padStart(5)} ${String(c.ready).padStart(6)} ${String(c["needs-review"]).padStart(13)} ${String(c["waiting-for-price-list"]).padStart(8)} ${String(c.excluded).padStart(9)}`,
    );
  }
  const tally = new Map<string, number>();
  for (const list of report.issues.values()) {
    for (const i of list)
      tally.set(
        `${i.severity}:${i.code}`,
        (tally.get(`${i.severity}:${i.code}`) ?? 0) + 1,
      );
  }
  lines.push("", "issues by code:");
  for (const [k, n] of [...tally].sort((a, b) => b[1] - a[1]))
    lines.push(`  ${String(n).padStart(4)}  ${k}`);
  lines.push(
    "",
    report.violations.length === 0
      ? "VIOLATIONS: none"
      : `VIOLATIONS (${report.violations.length}):`,
  );
  for (const v of report.violations) lines.push(`  - ${v}`);
  say(lines.join("\n"));
}

const say = (message: string): void => {
  process.stdout.write(`${message}\n`);
};

function main(): void {
  const path = process.argv[2] ?? "data/catalogue/schools.merged.json";
  const file = JSON.parse(readFileSync(path, "utf8")) as unknown;
  const rows = (file as { schools?: unknown })?.schools;
  if (!Array.isArray(rows)) {
    console.error(`${path}: expected { "version": 1, "schools": [...] }`);
    process.exit(1);
  }
  const report = validateDataset(rows);
  report.violations.push(...validateImporterContract(file));
  printReport(report, rows.length);
  if (report.violations.length > 0) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
