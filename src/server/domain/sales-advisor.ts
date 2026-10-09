import { z } from "zod";

import {
  CEFR_LEVELS,
  COURSE_TYPES,
  PRICE_UNITS,
  type CefrLevel,
} from "@/server/domain/enums";

/**
 * The Sales Advisor's pure rules (D-0037): what a student brief is, what is
 * still missing from it, when a person must take over, and how a model's wording
 * is checked before anyone sees it. No database, no model, no framework.
 *
 * The advisor never decides facts. Every school, price and entry level it shows
 * comes from the published catalogue; the model, when there is one, only words
 * what was retrieved, and `checkNarrative` throws its wording away if it adds
 * anything.
 */

export const ADVISOR_LOCALES = ["en", "ar"] as const;

export const briefSchema = z
  .object({
    locale: z.enum(ADVISOR_LOCALES).default("en"),
    /** ISO 3166-1 alpha-2, as the catalogue stores it. */
    country: z
      .string()
      .length(2)
      .regex(/^[A-Za-z]{2}$/)
      .transform((v) => v.toLowerCase())
      .optional(),
    courseType: z.enum(COURSE_TYPES).optional(),
    /** The student's CURRENT level. */
    level: z.enum(CEFR_LEVELS).optional(),
    budget: z
      .object({
        /** Integer minor units of `currency`. Never a float. */
        amountMinor: z.number().int().min(1).max(1_000_000_000),
        currency: z
          .string()
          .length(3)
          .regex(/^[A-Za-z]{3}$/)
          .transform((v) => v.toUpperCase()),
        unit: z.enum(PRICE_UNITS),
      })
      .strict()
      .optional(),
    durationWeeks: z.number().int().min(1).max(104).optional(),
    age: z.number().int().min(4).max(100).optional(),
    /** `YYYY-MM`. The catalogue holds no intake dates, so this is never matched. */
    startMonth: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
      .optional(),
    /**
     * Free text. Used ONLY to notice that a person is needed (see
     * `humanReviewReasons`). It is never stored and never sent to a model.
     */
    goals: z.string().trim().max(500).optional(),
  })
  .strict();

export type StudentBrief = z.infer<typeof briefSchema>;

export type MissingField =
  "country" | "courseType" | "level" | "budget" | "startMonth";

/**
 * What to ask next, most useful first. `country` is the only one without which
 * no search is made; the rest narrow it, and an unanswered one is said to be
 * unanswered rather than guessed.
 */
export function missingInformation(brief: StudentBrief): MissingField[] {
  const missing: MissingField[] = [];
  if (!brief.country) missing.push("country");
  if (!brief.courseType) missing.push("courseType");
  if (!brief.level) missing.push("level");
  if (!brief.budget) missing.push("budget");
  if (!brief.startMonth) missing.push("startMonth");
  return missing;
}

export const canSearch = (brief: StudentBrief) => Boolean(brief.country);

export type HumanReviewReason =
  | "visa"
  | "refund"
  | "complaint"
  | "guarantee"
  | "payment"
  | "application_status";

const REVIEW_PATTERNS: [HumanReviewReason, RegExp][] = [
  ["visa", /\bvisas?\b|immigration|تأشير|فيز[ا ة]/i],
  ["refund", /\brefund|money back|reimburs|استرداد|استرجاع/i],
  ["complaint", /complain|unhappy with|scam|fraud|شكوى|احتيال|نصب/i],
  [
    "guarantee",
    /guarantee|\bpromise\b|sure to be (accepted|admitted)|ضمان|اضمن|تضمن/i,
  ],
  ["payment", /\bpay(ment)?\b|invoice|deposit|bank transfer|دفع|فاتورة|تحويل/i],
  [
    "application_status",
    /my application|application status|\bstatus of\b|حالة (ال)?طلب|طلبي/i,
  ],
];

/** Topics the advisor does not handle. Pattern-based and deliberately cautious. */
export function humanReviewReasons(
  brief: Pick<StudentBrief, "goals">,
): HumanReviewReason[] {
  const text = brief.goals ?? "";
  return REVIEW_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(
    ([reason]) => reason,
  );
}

/** Level order for comparing a student's level with a course's minimum. */
export function levelAtLeast(
  have: CefrLevel,
  need: CefrLevel | null | undefined,
): boolean {
  if (!need) return true;
  return CEFR_LEVELS.indexOf(have) >= CEFR_LEVELS.indexOf(need);
}

/** What the fit checks need of a school. Structural, so tests need no database. */
export interface SchoolLimits {
  ageRange: { min: number | null; max: number | null } | null;
  weeks: { min: number; max: number | null };
}

/** A null range is "no limit overall"; an unset side is open on that side. */
export function ageFits(
  brief: Pick<StudentBrief, "age">,
  school: Pick<SchoolLimits, "ageRange">,
): boolean {
  if (!brief.age || !school.ageRange) return true;
  const { min, max } = school.ageRange;
  return (
    (min === null || brief.age >= min) && (max === null || brief.age <= max)
  );
}

/** The student's wanted length must fall inside what the school offers. */
export function durationFits(
  brief: Pick<StudentBrief, "durationWeeks">,
  school: Pick<SchoolLimits, "weeks">,
): boolean {
  if (!brief.durationWeeks) return true;
  const { min, max } = school.weeks;
  return (
    brief.durationWeeks >= min && (max === null || brief.durationWeeks <= max)
  );
}

// --- checking a model's wording -------------------------------------------

export const narrativeSchema = z
  .object({
    summary: z.string().trim().min(1).max(700),
    picks: z
      .array(
        z
          .object({
            schoolId: z.string().min(1).max(64),
            why: z.string().trim().min(1).max(350),
          })
          .strict(),
      )
      .max(8),
  })
  .strict();

export type Narrative = z.infer<typeof narrativeSchema>;

/** Words an advisor must never use about an outcome. */
const PROMISES =
  /guarantee|guaranteed|certain(ly)? (be )?(accepted|admitted|approved)|will be (accepted|admitted|approved)|100 ?%|no risk|visa (is )?(approved|assured)|ضمان|مضمون|أكيد (قبول|موافق)/i;

/** Digits as written in Arabic-Indic or Persian forms count as the digits they are. */
const toAsciiDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

const numbersIn = (text: string) =>
  toAsciiDigits(text).match(/\d+(?:[.,]\d+)?/g) ?? [];

/**
 * Accept a model's wording only if it adds nothing.
 *
 *  - it parses as the expected JSON, with no extra keys;
 *  - every school it names was one we retrieved, and none twice;
 *  - every number it writes already appears in the facts it was given;
 *  - it promises nothing about acceptance, approval or outcome.
 *
 * Returns the reason it was rejected, so the caller can record why it fell back
 * to the plain wording.
 */
export function checkNarrative(
  raw: string,
  retrievedIds: readonly string[],
  factsText: string,
):
  | { ok: true; narrative: Narrative }
  | {
      ok: false;
      reason:
        "not_json" | "shape" | "unknown_school" | "new_number" | "promise";
    } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "not_json" };
  }
  const parsed = narrativeSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: "shape" };
  const { narrative } = { narrative: parsed.data };

  const seen = new Set<string>();
  for (const pick of narrative.picks) {
    if (!retrievedIds.includes(pick.schoolId) || seen.has(pick.schoolId)) {
      return { ok: false, reason: "unknown_school" };
    }
    seen.add(pick.schoolId);
  }

  const text = [narrative.summary, ...narrative.picks.map((p) => p.why)].join(
    " ",
  );
  if (PROMISES.test(text)) return { ok: false, reason: "promise" };
  const known = new Set(numbersIn(factsText));
  if (numbersIn(text).some((n) => !known.has(n))) {
    return { ok: false, reason: "new_number" };
  }
  return { ok: true, narrative };
}
