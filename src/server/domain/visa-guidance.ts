/**
 * Visa Guidance rules (D-0049). Pure: no database, no model.
 *
 * The agent shares what the business has VERIFIED from an official source,
 * under a plain notice that this is general information. It never decides,
 * predicts or promises a visa outcome, and Bridge Knowledge is not a
 * government authority.
 */

/** Visa guidance lives in the knowledge base under keys that start with this. */
export const VISA_KEY_PREFIX = "visa-";

export const isVisaArticleKey = (key: string): boolean =>
  key.startsWith(VISA_KEY_PREFIX);

/** An article not re-checked in this many days is shown to staff as stale. */
export const VISA_STALE_DAYS = 180;

/** Shown with an answer that carries a source page ("linked below" is true). */
export const VISA_NOTICE = {
  en: "General information only, not legal or immigration advice. Bridge Knowledge is not a government authority and does not decide visas. Rules change: always confirm with the official source linked below.",
  ar: "معلومات عامة فقط وليست استشارة قانونية أو هجرية. بريدج نولدج ليست جهة حكومية ولا تبتّ في التأشيرات. القواعد تتغير: تأكد دائمًا من المصدر الرسمي المرفق أدناه.",
} as const;

/** Shown when no source is displayed, so it must not point at one. */
export const VISA_NOTICE_NO_SOURCE = {
  en: "General information only, not legal or immigration advice. Bridge Knowledge is not a government authority and does not decide visas. Rules change: always confirm with the official government source.",
  ar: "معلومات عامة فقط وليست استشارة قانونية أو هجرية. بريدج نولدج ليست جهة حكومية ولا تبتّ في التأشيرات. القواعد تتغير: تأكد دائمًا من المصدر الحكومي الرسمي.",
} as const;

export const visaNotice = (locale: "en" | "ar", hasSources: boolean): string =>
  hasSources ? VISA_NOTICE[locale] : VISA_NOTICE_NO_SOURCE[locale];

export type VisaReviewReason = "refusal_or_enforcement" | "legal_advice";

const REVIEW_PATTERNS: [VisaReviewReason, RegExp][] = [
  [
    "refusal_or_enforcement",
    /refus|reject|denied|denial|appeal|overstay|deport|expel|banned|\bban\b|revok|cancell?ed visa|رفض|مرفوض|استئناف|ترحيل|حظر|إلغاء التأشير|الغاء التأشير/i,
  ],
  [
    "legal_advice",
    /lawyer|attorney|solicitor|legal advice|\bsue\b|court|محامي|محكمة|استشارة قانونية/i,
  ],
];

/**
 * Questions a person must answer: a refusal, an enforcement matter, or a
 * request for legal advice. For these the agent shows no article, because a
 * general page can mislead someone whose case is already specific.
 */
export function visaReviewReasons(question: string): VisaReviewReason[] {
  return REVIEW_PATTERNS.filter(([, pattern]) => pattern.test(question)).map(
    ([reason]) => reason,
  );
}

export type VisaOutcome = "answered" | "no_source" | "needs_person";

/** answered: a verified official source matched. no_source: none did. */
export function visaOutcome(
  matches: number,
  reasons: readonly VisaReviewReason[],
): VisaOutcome {
  if (reasons.length > 0) return "needs_person";
  return matches > 0 ? "answered" : "no_source";
}

/** True when the last verification is older than the stale limit. */
export function isVisaArticleStale(verifiedAt: Date, now: Date): boolean {
  return now.getTime() - verifiedAt.getTime() > VISA_STALE_DAYS * 86_400_000;
}
