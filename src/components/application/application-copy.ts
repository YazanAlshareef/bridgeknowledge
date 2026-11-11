import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import type { Locale } from "@/lib/locale";

/**
 * Words shared by every place an application is drawn as a card or a summary:
 * the dashboard, the school's queue and the application page's header.
 *
 * Gulf register in Arabic; no em dashes. What the product already said is
 * reused rather than restated (the quoted-total labels on the application page
 * are the existing ones); the rest is new and flagged for a native read in
 * `docs/TASKS.md`.
 */
export interface ApplicationCopy {
  /** The quoted total's label: the figure is what the applicant was shown. */
  quotedTotal: string;
  /**
   * A draft has not been applied with yet, so its figure is the total shown
   * when it was started, not a quote the school has accepted.
   */
  quotedDraft: string;
  /** No stored total (an indicative quote): the school confirms the price. */
  priceToConfirm: string;
  /** The same state, said to the school: it is the one to settle the price. */
  priceToConfirmSchool: string;
  /** "Quoted total for 4 weeks": the unit the figure covers, in the label. */
  quotedTotalFor: (weeks: number) => string;
  /** The line under the figure on the application page. */
  coversWeeks: (weeks: number) => string;
  forPerson: (name: string) => string;
  /** "2 new messages", with the right plural. */
  newMessages: (count: number) => string;
  /** The copy button's name: it says what it copies, so each card's is its own. */
  copyReference: (reference: string) => string;
  /** The toast after a successful copy. */
  referenceCopied: string;
  /** The toast when the browser refuses (no permission, or an insecure page). */
  copyFailed: string;
}

export const APPLICATION_COPY: Record<Locale, ApplicationCopy> = {
  en: {
    quotedTotal: "Quoted total",
    quotedDraft: "Total when you started",
    priceToConfirm: "Price to be confirmed by the school",
    priceToConfirmSchool:
      "No total stored: confirm the price with the applicant",
    quotedTotalFor: (weeks) =>
      `Quoted total for ${weeks} ${weeks === 1 ? "week" : "weeks"}`,
    coversWeeks: (weeks) => `For ${weeks} ${weeks === 1 ? "week" : "weeks"}`,
    forPerson: (name) => `For ${name}`,
    newMessages: (count) =>
      `${count} new ${count === 1 ? "message" : "messages"}`,
    copyReference: (reference) => `Copy reference ${reference}`,
    referenceCopied: "Reference copied",
    copyFailed: "Could not copy it. Select the reference and copy it yourself.",
  },
  ar: {
    // One term for the quote everywhere: the application page already says
    // "السعر المعروض" (the price shown), so the cards do too.
    quotedTotal: "السعر المعروض",
    quotedDraft: "الإجمالي وقت ما بدأت الطلب",
    priceToConfirm: "السعر يؤكده المعهد",
    priceToConfirmSchool: "لا يوجد إجمالي محفوظ: أكّد السعر مع مقدّم الطلب",
    quotedTotalFor: (weeks) =>
      `السعر المعروض لمدة ${arabicCount(weeks, ARABIC_NOUNS.week, { oblique: true })}`,
    coversWeeks: (weeks) =>
      `لمدة ${arabicCount(weeks, ARABIC_NOUNS.week, { oblique: true })}`,
    forPerson: (name) => `باسم ${name}`,
    newMessages: (count) => arabicCount(count, ARABIC_NOUNS.newMessage),
    // "الرقم المرجعي" is the term the support and admissions screens use.
    copyReference: (reference) => `انسخ الرقم المرجعي ${reference}`,
    referenceCopied: "تم نسخ الرقم المرجعي",
    copyFailed: "ما قدرنا ننسخه. حدّد الرقم المرجعي وانسخه بنفسك.",
  },
};
