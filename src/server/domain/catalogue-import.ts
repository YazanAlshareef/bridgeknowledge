/**
 * Pure rules for the catalogue importer (no I/O): parse the merged catalogue
 * file, validate every row, and turn each loadable row into the normalised
 * shape the importer service writes. Unit-testable without a database.
 *
 * Nothing here trusts the file. The database has the final say (migration
 * 0024 constraints); this module exists so a bad row is reported in words
 * BEFORE a transaction opens, and so every problem is listed, not only the first.
 */
import { z } from "zod";

import {
  ACCOMMODATION_TYPES,
  CEFR_LEVELS,
  COURSE_TYPES,
  PRICE_UNITS,
} from "@/server/domain/enums";
import type {
  AccreditationKind,
  ConfidenceLevel,
  PriceBasis,
} from "@/server/domain/catalogue";
import { ACCREDITATION_KINDS, SOURCE_KINDS } from "@/server/domain/catalogue";

/** The file format version this importer understands. */
export const SUPPORTED_FILE_VERSIONS = [1] as const;

/**
 * Schools that must never load, whatever the file says (ELS: no written
 * permission; ILAC, Bellerbys, Embassy: not in this load). Matched three ways,
 * because a mistaken edit of `loadStatus` or a renamed slug must not get one
 * through:
 *
 * - by slug (exact list, plus any slug that starts with a listed group's key);
 * - by name, case-insensitive: "ELS" and "ILAC" as whole words (a substring
 *   would catch "Excels" and "Wells"), "bellerbys" and "embassy" anywhere;
 * - by website host: the group's domains and their subdomains, checked on the
 *   school's website and its source URLs.
 */
export const IMPORT_DENYLIST: readonly string[] = [
  "els-language-centers",
  "els-language-centres",
];

const DENY_NAME_PATTERNS: readonly RegExp[] = [
  /\bels\b/i,
  /\bilac\b/i,
  /bellerbys/i,
  /embassy/i,
];
// A slug is denied when any "-" separated segment is one of these, so
// "toronto-ilac" and "boston-els-centre" are caught as well as "els-boston".
const DENY_SLUG_SEGMENTS: readonly string[] = [
  "els",
  "ilac",
  "bellerbys",
  "embassy",
];
// Slug prefixes for fused spellings ("ilactoronto", "bellerbysglobal").
const DENY_SLUG_PREFIXES: readonly string[] = ["ilac", "bellerbys", "embassy"];
const DENY_HOSTS: readonly string[] = [
  "els.edu",
  "ilac.com",
  "bellerbys.com",
  "bellerbysglobal.com",
  "embassyenglish.com",
  "embassyces.com",
];

function hostDenied(url: unknown): boolean {
  if (typeof url !== "string") return false;
  let host: string;
  try {
    // "els.edu." (a trailing dot) is the same host.
    host = new URL(url).hostname.toLowerCase().replace(/\.+$/, "");
  } catch {
    return false;
  }
  return DENY_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Why a raw row is on the denylist, or null. Looks only at slug, name and URLs. */
export function denylistReason(raw: Record<string, unknown>): string | null {
  const slug = typeof raw.slug === "string" ? raw.slug.toLowerCase() : "";
  const name = typeof raw.name === "string" ? raw.name : "";
  if (IMPORT_DENYLIST.includes(slug)) return "slug is on the import denylist";
  if (
    slug.split("-").some((segment) => DENY_SLUG_SEGMENTS.includes(segment)) ||
    DENY_SLUG_PREFIXES.some((p) => slug.startsWith(p))
  ) {
    return "slug is on the import denylist (group name)";
  }
  // "E.L.S." and "E L S" are ELS: drop dots, then join runs of single letters.
  const plain = name
    .replace(/\./g, "")
    .replace(/\b([a-z])\s+(?=[a-z]\b)/gi, "$1");
  if (DENY_NAME_PATTERNS.some((re) => re.test(name) || re.test(plain))) {
    return "name is on the import denylist";
  }
  const urls = [
    raw.websiteUrl,
    ...(Array.isArray(raw.sourceUrls) ? raw.sourceUrls : []),
  ];
  if (urls.some(hostDenied)) return "website host is on the import denylist";
  return null;
}

const https = z
  .string()
  .regex(/^https:\/\/\S+$/, "must be an https URL with no spaces");
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date as YYYY-MM-DD")
  .refine((value) => {
    const d = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
  }, "is not a real calendar date");
const minor = z
  .number()
  .int("money must be an integer in minor units")
  .min(0, "money cannot be negative");
const text = z.string().trim().min(1);
const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be lower-case kebab-case");
const currency = z.string().regex(/^[A-Z]{3}$/, "must be an ISO 4217 code");

/** `VERIFIED` / "reported" / anything else (including "UNVERIFIED (note)"). */
export function normaliseConfidence(
  value: string | null | undefined,
): ConfidenceLevel {
  const v = (value ?? "").trim().toLowerCase();
  if (v === "verified" || v.startsWith("verified ")) return "verified";
  if (v === "reported" || v.startsWith("reported ")) return "reported";
  return "unverified";
}

const confidenceText = z.string().nullish();

const tierSchema = z.object({
  weeks: z.string().regex(/^\d+(?:-\d+|\+)?$/, 'must look like "1-4" or "36+"'),
  priceMinor: minor,
});

const courseSchema = z.object({
  title: text,
  courseType: z.enum(COURSE_TYPES),
  cefrLevel: z.enum(CEFR_LEVELS).nullish(),
  hoursPerWeek: z.number().int().positive().nullish(),
  lessonsPerWeek: z.number().int().positive().nullish(),
  minWeeks: z.number().int().min(1).nullish(),
  maxWeeks: z.number().int().min(1).nullish(),
  ageMin: z.number().int().min(0).nullish(),
  ageMax: z.number().int().min(0).nullish(),
  priceAmountMinor: minor,
  currency,
  priceUnit: z.enum(PRICE_UNITS),
  priceIsFrom: z.boolean().nullish(),
  /** The published price moves with the season: stored as an estimate. */
  priceVariesBySeason: z.boolean().nullish(),
  currencyInferred: z.boolean().nullish(),
  unitInferred: z.boolean().nullish(),
  priceCovers: z.string().nullish(),
  priceTiers: z.array(tierSchema).nullish(),
  promo: z
    .object({ priceMinor: minor, endsOn: isoDate, note: z.string().nullish() })
    .nullish(),
  enrolmentFeeMinor: minor.nullish(),
  intakes: z
    .array(
      z.object({
        startsOn: isoDate,
        endsOn: isoDate.nullish(),
        placesNote: z.string().nullish(),
      }),
    )
    .nullish(),
  intakeNote: z.string().nullish(),
  requirementsNoteEn: z.string().nullish(),
  requirementsNoteAr: z.string().nullish(),
  requiresPlacementTest: z.boolean().nullish(),
  requiredDocuments: z.array(text).nullish(),
  sourceUrl: https,
  checkedOn: isoDate,
  confidence: confidenceText,
});

const accommodationSchema = z.object({
  name: text,
  accommodationType: z.enum(ACCOMMODATION_TYPES),
  /** Null = the school publishes no price. The schema cannot hold that, so it is skipped. */
  priceAmountMinor: minor.nullish(),
  currency: currency.nullish(),
  priceUnit: z.enum(PRICE_UNITS).nullish(),
  priceIsFrom: z.boolean().nullish(),
  /** The published price moves with the season: stored as an estimate. */
  priceVariesBySeason: z.boolean().nullish(),
  currencyInferred: z.boolean().nullish(),
  priceCovers: z.string().nullish(),
  isFemaleOnly: z.boolean().nullish(),
  isMaleOnly: z.boolean().nullish(),
  sourceUrl: https.nullish(),
  checkedOn: isoDate.nullish(),
  confidence: confidenceText,
});

const accreditationSchema = z.object({
  body: text,
  kind: z.enum(ACCREDITATION_KINDS).nullish(),
  registrationNumber: z.string().nullish(),
  registerUrl: https.nullish(),
  registerShows: z.string().nullish(),
  checkedOn: isoDate.nullish(),
  confidence: confidenceText,
});

const schoolRowSchema = z.object({
  slug,
  name: text,
  loadStatus: z.string(),
  country: z
    .string()
    .regex(/^[a-z]{2}$/, "must be a lower-case ISO country code"),
  city: text,
  citySlug: slug.nullish(),
  summaryEn: z.string().nullish(),
  summaryAr: z.string().nullish(),
  descriptionEn: z.string().nullish(),
  descriptionAr: z.string().nullish(),
  websiteUrl: https.nullish(),
  yearFounded: z.number().int().min(1800).max(2100).nullish(),
  addressText: z.string().nullish(),
  mapUrl: https.nullish(),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
  contact: z
    .object({
      email: z.email().nullish(),
      phone: z.string().nullish(),
      note: z.string().nullish(),
    })
    .nullish(),
  faqs: z
    .array(
      z.object({
        questionEn: text,
        answerEn: text,
        questionAr: z.string().nullish(),
        answerAr: z.string().nullish(),
      }),
    )
    .nullish(),
  accreditations: z.array(accreditationSchema).nullish(),
  sourceUrls: z.array(https).min(1, "needs at least one source URL"),
  sources: z
    .array(
      z.object({
        label: text,
        url: https,
        kind: z.enum(SOURCE_KINDS).nullish(),
        retrievedOn: isoDate.nullish(),
      }),
    )
    .nullish(),
  checkedOn: isoDate,
  confidence: z
    .union([z.string(), z.object({ identity: z.string().nullish() }).loose()])
    .nullish(),
  courses: z.array(courseSchema).nullish(),
  accommodation: z.array(accommodationSchema).nullish(),
});

const fileSchema = z.object({
  version: z.number(),
  generatedOn: isoDate.nullish(),
  status: z.string().nullish(),
  /** Countries to create if absent. Existing countries are never modified. */
  countries: z
    .array(
      z.object({
        code: z.string().regex(/^[a-z]{2}$/, "must be a lower-case ISO code"),
        slug,
        nameEn: text,
        nameAr: z.string().nullish(),
      }),
    )
    .nullish(),
  /** Cities to create if absent. Existing cities are never modified. */
  cities: z
    .array(
      z.object({
        countryCode: z.string().regex(/^[a-z]{2}$/),
        slug,
        nameEn: text,
        nameAr: z.string().nullish(),
      }),
    )
    .nullish(),
  schools: z.array(
    z.object({ slug: z.string(), loadStatus: z.string() }).loose(),
  ),
});

// ---------------------------------------------------------------------------
// Normalised output

export interface NormalisedTier {
  fromWeeks: number;
  priceMinor: number;
}

export interface NormalisedCourse {
  slug: string;
  name: string;
  courseType: (typeof COURSE_TYPES)[number];
  minEnglishLevel: (typeof CEFR_LEVELS)[number] | null;
  hoursPerWeek: number | null;
  lessonsPerWeek: number | null;
  minWeeks: number;
  maxWeeks: number | null;
  minAge: number | null;
  maxAge: number | null;
  priceAmountMinor: number;
  priceCurrency: string;
  priceUnit: (typeof PRICE_UNITS)[number];
  priceBasis: PriceBasis;
  priceNote: string | null;
  priceSourceUrl: string;
  priceCheckedOn: string;
  priceConfidence: ConfidenceLevel;
  enrolmentFeeMinor: number;
  /** False when the file has no fee: the 0 above then means "unknown", not free. */
  enrolmentFeePublished: boolean;
  promoPriceMinor: number | null;
  promoEndsOn: string | null;
  promoNote: string | null;
  intakeNote: string | null;
  requirementsNoteEn: string | null;
  requirementsNoteAr: string | null;
  requiresPlacementTest: boolean | null;
  requiredDocuments: string[];
  tiers: NormalisedTier[];
  intakes: {
    startsOn: string;
    endsOn: string | null;
    placesNote: string | null;
  }[];
}

export interface NormalisedAccommodation {
  name: string;
  accommodationType: (typeof ACCOMMODATION_TYPES)[number];
  priceAmountMinor: number;
  priceCurrency: string;
  priceUnit: (typeof PRICE_UNITS)[number];
  priceBasis: PriceBasis;
  priceNote: string | null;
  priceSourceUrl: string;
  priceCheckedOn: string;
  priceConfidence: ConfidenceLevel;
  isFemaleOnly: boolean;
  isMaleOnly: boolean;
}

export interface NormalisedAccreditation {
  body: string;
  kind: AccreditationKind;
  registrationNumber: string | null;
  registerUrl: string | null;
  registerShows: string | null;
  checkedOn: string | null;
  confidence: ConfidenceLevel;
}

export interface NormalisedSchool {
  slug: string;
  name: string;
  countryCode: string;
  citySlug: string;
  cityName: string;
  summary: string | null;
  summaryAr: string | null;
  description: string | null;
  descriptionAr: string | null;
  websiteUrl: string | null;
  yearFounded: number | null;
  addressText: string | null;
  mapUrl: string | null;
  latitude: string | null;
  longitude: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactNote: string | null;
  sourceUrl: string;
  checkedOn: string;
  confidence: ConfidenceLevel;
  /** Names of VERIFIED `quality` accreditations only: what the legacy text[] may hold. */
  verifiedAccreditationNames: string[];
  accreditations: NormalisedAccreditation[];
  sources: { label: string; url: string; kind: string; retrievedOn: string }[];
  faqs: {
    position: number;
    questionEn: string;
    answerEn: string;
    questionAr: string | null;
    answerAr: string | null;
  }[];
  courses: NormalisedCourse[];
  accommodations: NormalisedAccommodation[];
  warnings: string[];
}

export interface SkippedRow {
  slug: string;
  reason: string;
}

export interface InvalidRow {
  slug: string;
  problems: string[];
}

export interface ParsedCatalogue {
  generatedOn: string | null;
  countries: {
    code: string;
    slug: string;
    nameEn: string;
    nameAr: string | null;
  }[];
  cities: {
    countryCode: string;
    slug: string;
    nameEn: string;
    nameAr: string | null;
  }[];
  rows: NormalisedSchool[];
  skipped: SkippedRow[];
  invalid: InvalidRow[];
  /** Problems with the file as a whole (wrong version, not JSON shape). */
  fileProblems: string[];
}

// ---------------------------------------------------------------------------

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Unique, deterministic slugs for a school's course titles. */
export function deriveCourseSlugs(titles: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return titles.map((title) => {
    const base = slugify(title) || "course";
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  });
}

/**
 * `"1-4","5-11","12-23","36+"` -> `from_weeks` ladder. The ladder must start
 * at week 1... or wherever the first tier starts, run in order with no gap or
 * overlap, and end open ("N+") only as its last tier.
 */
export function parseTierLadder(
  tiers: readonly { weeks: string; priceMinor: number }[],
): { tiers: NormalisedTier[]; problems: string[] } {
  const problems: string[] = [];
  const out: NormalisedTier[] = [];
  let expectedNext: number | null = null;
  tiers.forEach((tier, index) => {
    const open = tier.weeks.endsWith("+");
    const [a, b] = tier.weeks.replace("+", "").split("-");
    const from = Number(a);
    const to = open ? null : b === undefined ? from : Number(b);
    if (from < 1) problems.push(`tier "${tier.weeks}" starts before week 1`);
    if (to !== null && to < from)
      problems.push(`tier "${tier.weeks}" ends before it starts`);
    if (expectedNext !== null && from !== expectedNext) {
      problems.push(
        `tier "${tier.weeks}" does not follow on from the previous tier (expected week ${expectedNext})`,
      );
    }
    if (open && index !== tiers.length - 1) {
      problems.push(`open tier "${tier.weeks}" must be the last tier`);
    }
    expectedNext = to === null ? null : to + 1;
    out.push({ fromWeeks: from, priceMinor: tier.priceMinor });
  });
  return { tiers: out, problems };
}

function issuePath(path: readonly PropertyKey[]): string {
  return path.map(String).join(".") || "(row)";
}

function normaliseRow(row: z.infer<typeof schoolRowSchema>): {
  school?: NormalisedSchool;
  problems: string[];
} {
  const problems: string[] = [];
  const warnings: string[] = [];

  const courses = row.courses ?? [];
  const slugs = deriveCourseSlugs(courses.map((c) => c.title));
  const normalisedCourses: NormalisedCourse[] = courses.map((c, i) => {
    const label = `courses.${i} ("${c.title}")`;
    const inferred = c.currencyInferred || c.unitInferred;
    const basis: PriceBasis =
      c.priceVariesBySeason || (!c.priceIsFrom && inferred)
        ? "estimate"
        : c.priceIsFrom
          ? "from"
          : "exact";
    if (c.priceVariesBySeason)
      warnings.push(`${label}: price varies by season, basis estimate`);
    const notes = [c.priceCovers?.trim()].filter(Boolean) as string[];
    // Absent is not free: stored as 0 with enrolmentFeePublished false, so
    // every display and quote says "not published" rather than "no fee".
    if (c.enrolmentFeeMinor == null) {
      warnings.push(
        `${label}: enrolment fee not published, flagged as not published (not free)`,
      );
    }
    if (c.currencyInferred)
      warnings.push(`${label}: currency inferred, not stated by the school`);
    if (c.unitInferred)
      warnings.push(`${label}: price unit inferred, not stated by the school`);
    if (c.maxWeeks != null && c.maxWeeks < (c.minWeeks ?? 1)) {
      problems.push(`${label}: maxWeeks is below minWeeks`);
    }
    if (c.ageMin != null && c.ageMax != null && c.ageMax < c.ageMin) {
      problems.push(`${label}: ageMax is below ageMin`);
    }
    if (c.promo && c.promo.priceMinor >= c.priceAmountMinor) {
      problems.push(`${label}: promotion price must be below the list price`);
    }
    let tiers: NormalisedTier[] = [];
    if (c.priceTiers?.length) {
      const parsed = parseTierLadder(c.priceTiers);
      problems.push(...parsed.problems.map((p) => `${label}: ${p}`));
      tiers = parsed.tiers;
    }
    const intakes = c.intakes ?? [];
    const starts = new Set<string>();
    for (const intake of intakes) {
      if (starts.has(intake.startsOn))
        problems.push(`${label}: intake ${intake.startsOn} listed twice`);
      starts.add(intake.startsOn);
      if (intake.endsOn && intake.endsOn < intake.startsOn) {
        problems.push(
          `${label}: intake ${intake.startsOn} ends before it starts`,
        );
      }
    }
    return {
      slug: slugs[i]!,
      name: c.title,
      courseType: c.courseType,
      minEnglishLevel: c.cefrLevel ?? null,
      hoursPerWeek: c.hoursPerWeek ?? null,
      lessonsPerWeek: c.lessonsPerWeek ?? null,
      minWeeks: c.minWeeks ?? 1,
      maxWeeks: c.maxWeeks ?? null,
      minAge: c.ageMin ?? null,
      maxAge: c.ageMax ?? null,
      priceAmountMinor: c.priceAmountMinor,
      priceCurrency: c.currency,
      priceUnit: c.priceUnit,
      priceBasis: basis,
      priceNote: notes.length ? notes.join(" ") : null,
      priceSourceUrl: c.sourceUrl,
      priceCheckedOn: c.checkedOn,
      priceConfidence: normaliseConfidence(c.confidence),
      enrolmentFeeMinor: c.enrolmentFeeMinor ?? 0,
      enrolmentFeePublished: c.enrolmentFeeMinor != null,
      promoPriceMinor: c.promo?.priceMinor ?? null,
      promoEndsOn: c.promo?.endsOn ?? null,
      promoNote: c.promo?.note ?? null,
      intakeNote: c.intakeNote ?? null,
      requirementsNoteEn: c.requirementsNoteEn ?? null,
      requirementsNoteAr: c.requirementsNoteAr ?? null,
      requiresPlacementTest: c.requiresPlacementTest ?? null,
      requiredDocuments: c.requiredDocuments ?? [],
      tiers,
      intakes: intakes.map((i) => ({
        startsOn: i.startsOn,
        endsOn: i.endsOn ?? null,
        placesNote: i.placesNote ?? null,
      })),
    };
  });

  const accommodations: NormalisedAccommodation[] = [];
  const seenNames = new Set<string>();
  (row.accommodation ?? []).forEach((a, i) => {
    const label = `accommodation.${i} ("${a.name}")`;
    if (seenNames.has(a.name)) problems.push(`${label}: name listed twice`);
    seenNames.add(a.name);
    if (a.priceAmountMinor == null) {
      warnings.push(
        `${label}: no price published, skipped (the catalogue cannot hold an unknown price)`,
      );
      return;
    }
    if (!a.currency || !a.priceUnit) {
      problems.push(`${label}: a price needs a currency and a unit`);
      return;
    }
    if (!a.sourceUrl || !a.checkedOn) {
      problems.push(`${label}: a price needs sourceUrl and checkedOn`);
      return;
    }
    if (a.isFemaleOnly && a.isMaleOnly)
      problems.push(`${label}: cannot be both female-only and male-only`);
    const inferred = a.currencyInferred;
    if (a.priceVariesBySeason)
      warnings.push(`${label}: price varies by season, basis estimate`);
    if (inferred)
      warnings.push(`${label}: currency inferred, not stated by the school`);
    accommodations.push({
      name: a.name,
      accommodationType: a.accommodationType,
      priceAmountMinor: a.priceAmountMinor,
      priceCurrency: a.currency,
      priceUnit: a.priceUnit,
      priceBasis: a.priceVariesBySeason
        ? "estimate"
        : a.priceIsFrom
          ? "from"
          : inferred
            ? "estimate"
            : "exact",
      priceNote: a.priceCovers?.trim() || null,
      priceSourceUrl: a.sourceUrl,
      priceCheckedOn: a.checkedOn,
      priceConfidence: normaliseConfidence(a.confidence),
      isFemaleOnly: a.isFemaleOnly ?? false,
      isMaleOnly: a.isMaleOnly ?? false,
    });
  });

  const accreditations: NormalisedAccreditation[] = [];
  const accKeys = new Set<string>();
  (row.accreditations ?? []).forEach((a, i) => {
    const confidence = normaliseConfidence(a.confidence);
    const kind: AccreditationKind =
      a.kind ??
      (confidence === "verified" && a.registerUrl
        ? "quality"
        : "claim_unverified");
    const label = `accreditations.${i} ("${a.body}")`;
    if (kind === "claim_unverified" && confidence === "verified") {
      problems.push(`${label}: a school's own claim cannot be marked verified`);
    }
    if (kind === "registration" && !a.registrationNumber?.trim()) {
      problems.push(`${label}: a registration needs its number`);
    }
    if (confidence === "verified" && (!a.registerUrl || !a.checkedOn)) {
      problems.push(`${label}: verified needs registerUrl and checkedOn`);
    }
    const key = `${a.body}\u0000${kind}`;
    if (accKeys.has(key)) problems.push(`${label}: listed twice as ${kind}`);
    accKeys.add(key);
    accreditations.push({
      body: a.body,
      kind,
      registrationNumber: a.registrationNumber?.trim() || null,
      registerUrl: a.registerUrl ?? null,
      registerShows: a.registerShows ?? null,
      checkedOn: a.checkedOn ?? null,
      confidence,
    });
  });

  const faqs = (row.faqs ?? []).map((f, position) => {
    if (!!f.questionAr !== !!f.answerAr) {
      problems.push(
        `faqs.${position}: Arabic question and answer come together`,
      );
    }
    return {
      position,
      questionEn: f.questionEn,
      answerEn: f.answerEn,
      questionAr: f.questionAr || null,
      answerAr: f.answerAr || null,
    };
  });

  if ((row.latitude == null) !== (row.longitude == null)) {
    problems.push("latitude and longitude come together");
  }

  const checkedOn = row.checkedOn;
  const sources = [
    ...row.sourceUrls.map((url) => ({
      label: new URL(url).hostname,
      url,
      kind: "school_website" as string,
      retrievedOn: checkedOn,
    })),
    ...(row.sources ?? []).map((s) => ({
      label: s.label,
      url: s.url,
      kind: s.kind ?? "other",
      retrievedOn: s.retrievedOn ?? checkedOn,
    })),
  ];
  const dedupedSources = [...new Map(sources.map((s) => [s.url, s])).values()];

  const rowConfidence =
    typeof row.confidence === "string"
      ? row.confidence
      : row.confidence?.identity;

  if (problems.length) return { problems };
  return {
    problems,
    school: {
      slug: row.slug,
      name: row.name,
      countryCode: row.country,
      citySlug: row.citySlug ?? slugify(row.city),
      cityName: row.city,
      summary: row.summaryEn ?? null,
      summaryAr: row.summaryAr ?? null,
      description: row.descriptionEn ?? null,
      descriptionAr: row.descriptionAr ?? null,
      websiteUrl: row.websiteUrl ?? null,
      yearFounded: row.yearFounded ?? null,
      addressText: row.addressText ?? null,
      mapUrl: row.mapUrl ?? null,
      latitude: row.latitude == null ? null : row.latitude.toFixed(6),
      longitude: row.longitude == null ? null : row.longitude.toFixed(6),
      contactEmail: row.contact?.email ?? null,
      contactPhone: row.contact?.phone ?? null,
      contactNote: row.contact?.note ?? null,
      sourceUrl: row.sourceUrls[0]!,
      checkedOn,
      confidence: normaliseConfidence(rowConfidence),
      verifiedAccreditationNames: accreditations
        .filter((a) => a.kind === "quality" && a.confidence === "verified")
        .map((a) => a.body),
      accreditations,
      sources: dedupedSources,
      faqs,
      courses: normalisedCourses,
      accommodations,
      warnings,
    },
  };
}

/**
 * Parse and validate the merged catalogue file. Only rows with
 * `loadStatus === "ready"` (and not on the denylist) are validated in full;
 * every other row is reported as skipped with its reason.
 */
export function parseCatalogueFile(input: unknown): ParsedCatalogue {
  const result: ParsedCatalogue = {
    generatedOn: null,
    countries: [],
    cities: [],
    rows: [],
    skipped: [],
    invalid: [],
    fileProblems: [],
  };
  const head = fileSchema.safeParse(input);
  if (!head.success) {
    result.fileProblems = head.error.issues.map(
      (i) => `${issuePath(i.path)}: ${i.message}`,
    );
    return result;
  }
  const file = head.data;
  if (!(SUPPORTED_FILE_VERSIONS as readonly number[]).includes(file.version)) {
    result.fileProblems.push(
      `version ${file.version} is not supported (this importer reads ${SUPPORTED_FILE_VERSIONS.join(", ")})`,
    );
    return result;
  }
  result.generatedOn = file.generatedOn ?? null;
  result.countries = (file.countries ?? []).map((c) => ({
    ...c,
    nameAr: c.nameAr ?? null,
  }));
  const codes = result.countries.map((c) => c.code);
  for (const dup of codes.filter((c, i) => codes.indexOf(c) !== i)) {
    result.fileProblems.push(`countries: code "${dup}" is listed twice`);
  }
  result.cities = (file.cities ?? []).map((c) => ({
    ...c,
    nameAr: c.nameAr ?? null,
  }));

  const seen = new Set<string>();
  for (const raw of file.schools) {
    if (seen.has(raw.slug)) {
      result.invalid.push({
        slug: raw.slug,
        problems: ["slug appears twice in the file"],
      });
      continue;
    }
    seen.add(raw.slug);
    const denied = denylistReason(raw as Record<string, unknown>);
    if (denied) {
      result.skipped.push({
        slug: raw.slug,
        reason: `${denied}: never loaded, whatever its loadStatus`,
      });
      continue;
    }
    if (raw.loadStatus !== "ready") {
      result.skipped.push({
        slug: raw.slug,
        reason: `loadStatus is "${raw.loadStatus}", not "ready"`,
      });
      continue;
    }
    const parsed = schoolRowSchema.safeParse(raw);
    if (!parsed.success) {
      result.invalid.push({
        slug: raw.slug,
        problems: parsed.error.issues.map(
          (i) => `${issuePath(i.path)}: ${i.message}`,
        ),
      });
      continue;
    }
    const normalised = normaliseRow(parsed.data);
    if (normalised.school) result.rows.push(normalised.school);
    else result.invalid.push({ slug: raw.slug, problems: normalised.problems });
  }
  return result;
}

/**
 * The 20 invented demo schools from `scripts/seed-catalogue.ts`. Identified by
 * this fixed list, never by "everything not in the file", so a school a real
 * partner created later is never archived by accident. A unit test keeps this
 * list equal to the seed.
 */
export const DEMO_SCHOOL_SLUGS: readonly string[] = [
  "thames-language-institute",
  "northgate-english-academy",
  "seacliff-school-of-english",
  "castlerock-english-school",
  "meadowbridge-study-centre",
  "liffey-college-of-english",
  "harbour-lane-language-school",
  "westwater-english-institute",
  "maple-ridge-language-centre",
  "pacific-gate-english-college",
  "riverbend-language-academy",
  "harbourline-english-college",
  "southbank-english-institute",
  "sunport-language-school",
  "bayfront-school-of-english",
  "stonebay-english-centre",
  "charles-river-english-academy",
  "sunset-coast-language-institute",
  "midtown-english-college",
  "kauri-park-english-school",
];
