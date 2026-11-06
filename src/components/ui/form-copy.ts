import type { Locale } from "@/lib/locale";

/**
 * The words the shared form pieces need (D-0058): the "optional" mark, the
 * line that opens a form, the show-password button and the error summary's
 * heading. The ui components have no locale of their own, so a form passes
 * the word it wants, from here.
 */
export const FORM_COPY = {
  en: {
    optional: "optional",
    note: "All fields are required unless marked optional.",
    show: "Show",
    summaryTitle: "There is a problem with this form",
  },
  ar: {
    optional: "اختياري",
    note: "كل الحقول مطلوبة ما لم يُذكر أنها اختيارية.",
    show: "إظهار",
    summaryTitle: "يوجد في النموذج ما يحتاج إلى تصحيح",
  },
} satisfies Record<Locale, Record<string, string>>;
