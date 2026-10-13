/**
 * Marketing rules (D-0050). Pure: no database, no clock, no model.
 *
 * Marketing prepares DRAFTS. A draft is not published content: it becomes
 * public only when a person posts it themselves, after approving it. Nothing
 * here sends, posts or schedules anything.
 */

import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";

export const MARKETING_CHANNELS = ["website", "email", "social"] as const;
export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];

export const MARKETING_STATUSES = [
  "draft",
  "approved",
  "published",
  "rejected",
] as const;
export type MarketingStatus = (typeof MARKETING_STATUSES)[number];

export const MARKETING_LIMITS = {
  title: 120,
  body: 2000,
  note: 500,
  /** Drafts waiting this long for a decision are flagged to staff. */
  staleHours: 72,
} as const;

const TRANSITIONS: Record<MarketingStatus, readonly MarketingStatus[]> = {
  draft: ["approved", "rejected"],
  approved: ["published", "rejected"],
  published: [],
  rejected: [],
};

export function canTransitionMarketing(
  from: MarketingStatus,
  to: MarketingStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Only an unapproved draft can still be edited. */
export const canEditMarketing = (status: MarketingStatus): boolean =>
  status === "draft";

export interface CopyViolation {
  rule: string;
  /** What is wrong, in plain words, for the person fixing it. */
  label: string;
}

/**
 * The product's compliance rules for marketing copy (docs/SECURITY.md, the
 * design standard): no guarantees, no visa promises, no invented social proof,
 * no claim of platform verification or authority, no superlatives, no pressure.
 *
 * These are keyword patterns, not understanding. They catch the common phrasings
 * in English and Arabic and err towards blocking, but a determined rewording
 * passes. A person must still read every draft before approving it.
 * Approval is refused while any rule matches.
 */
// Patterns below are written against `foldArabic` output: no hamza, no diacritics.
const AR_VISA = "(?:ال)?تاشير(?:ة|تك)";
const AR_NUM = "[\\d,٠-٩٬]+";
const AR_PERIOD = "(?:يوم|ايام|اسبوع|اسابيع|شهر|اشهر)";

const RULES: { rule: string; label: string; pattern: RegExp }[] = [
  {
    rule: "guarantee",
    label: "Promises or guarantees an outcome",
    pattern: /guarante|100\s?%|risk[- ]free|no risk|نضمن|يضمن|اضمن|ضمان|مضمون/i,
  },
  {
    rule: "visa_promise",
    label: "Promises or sells a visa outcome",
    pattern: new RegExp(
      [
        "(get|secure|guarantee|obtain|arrange|win)\\w*\\s+(your\\s+)?(student\\s+)?visa",
        "visa[\\s-]+(approv\\w*|guarantee\\w*)",
        "visa\\s+in\\s+\\d+\\s+(days?|weeks?|months?)",
        `${AR_VISA}\\s+مضمونة`,
        `(نحصل|نستخرج|نخلص|نؤمن|احصل|استخرج)\\s+(لك\\s+)?(علي\\s+)?${AR_VISA}`,
        `${AR_VISA}\\s+معنا`,
        `${AR_VISA}\\s+(?:\\S+\\s+){0,3}?في\\s+${AR_NUM}\\s+${AR_PERIOD}`,
      ].join("|"),
      "i",
    ),
  },
  {
    rule: "social_proof",
    label: "Counts, ratings or testimonials the platform cannot prove",
    pattern: new RegExp(
      [
        "\\b\\d[\\d,]*\\+?\\s+(happy\\s+|satisfied\\s+)?(students|families|parents)\\b",
        "trusted by|five[- ]star|\\b5[- ]star|\\b\\d(\\.\\d)?\\s*\\/\\s*5\\b|testimonial|\\brated\\b",
        `${AR_NUM}\\+?\\s+(?:طالب|طلاب|طالبة|اسرة|عائلة|اولياء)`,
        "(?:\\d|٥)\\s+نجوم|نجوم\\s+(?:\\d|٥)|تقييم|شهادات\\s+(?:الطلاب|العملاء)|يثق\\s+بنا",
      ].join("|"),
      "i",
    ),
  },
  {
    rule: "verification_claim",
    label:
      "Claims verification, accreditation or partnership by Bridge Knowledge",
    pattern:
      /verified by (us|bridge)|platform[- ]verified|officially\s+(approved|accredited|recognised|recognized)|official partner|accredited and verified|معتمد رسميا|معتمد من بريدج|موثق|شريك رسمي/i,
  },
  {
    rule: "superlative",
    label: "Uses a superlative that cannot be proved",
    pattern:
      /\b(best|#1|number one|top[- ]rated|leading|cheapest)\b|الافضل|الارخص|رقم 1|رقم واحد/i,
  },
  {
    rule: "pressure",
    label: "Uses pressure or false urgency",
    pattern:
      /last chance|limited spots|only \d+ (spots|places) left|hurry|act now|book now|بسرعة قبل|اخر فرصة|سجل الان|الاماكن محدودة|المقاعد محدودة|عرض محدود/i,
  },
];

/**
 * Fold what Arabic writers vary without changing the word: diacritics, the
 * tatweel, hamza and alif-maqsura/ta-marbuta forms, so one pattern covers them.
 */
const foldArabic = (text: string): string =>
  text
    .normalize("NFKC")
    .replace(/[ً-ٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي");

/** Every rule the copy breaks. Empty means it may be approved. */
export function checkCopy(...texts: string[]): CopyViolation[] {
  const text = foldArabic(texts.join("\n"));
  return RULES.filter(({ pattern }) => pattern.test(text)).map(
    ({ rule, label }) => ({ rule, label }),
  );
}

export interface SchoolFacts {
  name: string;
  city: string;
  country: string;
  publishedCourses: number;
  /** As the school reported them; never presented as verified. */
  accreditations: readonly string[];
}

/**
 * A factual announcement from catalogue data: where the school is, how many
 * courses are listed, and the accreditations THE SCHOOL REPORTS. No price, no
 * ranking, no claim about quality, so it passes `checkCopy` by construction.
 */
export function announceSchool(
  facts: SchoolFacts,
  locale: "en" | "ar",
): { title: string; body: string } {
  const accreditations = facts.accreditations.slice(0, 5).join(", ");
  if (locale === "ar") {
    return {
      title: `${facts.name} في ${facts.city}`.slice(0, MARKETING_LIMITS.title),
      body: [
        `${facts.name} في ${facts.city}، ${facts.country}: ${arabicCount(facts.publishedCourses, ARABIC_NOUNS.course)} مدرجة على بريدج نولدج.`,
        accreditations
          ? `الاعتمادات التي أوردها المعهد: ${accreditations}.`
          : null,
        "اطّلع على التفاصيل وقارن قبل أن تقرر.",
      ]
        .filter(Boolean)
        .join(" ")
        .slice(0, MARKETING_LIMITS.body),
    };
  }
  return {
    title: `${facts.name} in ${facts.city}`.slice(0, MARKETING_LIMITS.title),
    body: [
      `${facts.name} in ${facts.city}, ${facts.country}, has ${facts.publishedCourses} course${facts.publishedCourses === 1 ? "" : "s"} listed on Bridge Knowledge.`,
      accreditations
        ? `Accreditations listed by the school: ${accreditations}.`
        : null,
      "See the details and compare before you decide.",
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, MARKETING_LIMITS.body),
  };
}

export function isMarketingStale(createdAt: Date, now: Date): boolean {
  return (
    now.getTime() - createdAt.getTime() >
    MARKETING_LIMITS.staleHours * 3_600_000
  );
}
