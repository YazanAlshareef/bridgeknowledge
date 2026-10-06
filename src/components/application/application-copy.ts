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
  /** "Quoted total for 4 weeks": the unit the figure covers, in the label. */
  quotedTotalFor: (weeks: number) => string;
  /** The line under the figure on the application page. */
  coversWeeks: (weeks: number) => string;
  forPerson: (name: string) => string;
  /** "2 new messages", with the right plural. */
  newMessages: (count: number) => string;
}

export const APPLICATION_COPY: Record<Locale, ApplicationCopy> = {
  en: {
    quotedTotal: "Quoted total",
    quotedDraft: "Total when you started",
    quotedTotalFor: (weeks) =>
      `Quoted total for ${weeks} ${weeks === 1 ? "week" : "weeks"}`,
    coversWeeks: (weeks) => `For ${weeks} ${weeks === 1 ? "week" : "weeks"}`,
    forPerson: (name) => `For ${name}`,
    newMessages: (count) =>
      `${count} new ${count === 1 ? "message" : "messages"}`,
  },
  ar: {
    // One term for the quote everywhere: the application page already says
    // "السعر المعروض" (the price shown), so the cards do too.
    quotedTotal: "السعر المعروض",
    quotedDraft: "الإجمالي وقت ما بدأت الطلب",
    quotedTotalFor: (weeks) =>
      `السعر المعروض لمدة ${arabicCount(weeks, ARABIC_NOUNS.week, { oblique: true })}`,
    coversWeeks: (weeks) =>
      `لمدة ${arabicCount(weeks, ARABIC_NOUNS.week, { oblique: true })}`,
    forPerson: (name) => `باسم ${name}`,
    newMessages: (count) => arabicCount(count, ARABIC_NOUNS.newMessage),
  },
};
