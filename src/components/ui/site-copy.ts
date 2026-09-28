import { arabicCount } from "@/lib/arabic-count";
import type { Locale } from "@/lib/locale";

/**
 * Words for the site chrome (header, footer, language toggle), in both
 * product locales.
 *
 * `satisfies Record<Locale, SiteCopy>` means an English string added
 * without its Arabic partner fails `pnpm typecheck` — the translation cannot
 * silently fall behind. Arabic is written for Gulf readers (see the
 * `saudi-arabic-writing` skill): plain and warm rather than formal, and no
 * em dashes, which read as translated.
 */
export interface SiteCopy {
  brand: string;
  primaryNav: string;
  destinations: string;
  allDestinations: string;
  courses: string;
  allCourses: string;
  findSchool: string;
  dashboard: string;
  schoolApplications: string;
  signIn: string;
  createAccount: string;
  signOut: string;
  menu: string;
  /** Label naming the OTHER language — the one a click switches to. */
  switchLanguage: string;
  switchLanguageAria: string;
  schoolsCount: (n: number) => string;
  footerTagline: string;
  footerNav: string;
  footerCompliance: string;
}

export const SITE_COPY = {
  en: {
    brand: "Bridge Knowledge",
    primaryNav: "Primary",
    destinations: "Destinations",
    allDestinations: "All destinations",
    courses: "Courses",
    allCourses: "All courses",
    findSchool: "Find a school",
    dashboard: "Dashboard",
    schoolApplications: "Applications",
    signIn: "Sign in",
    createAccount: "Create account",
    signOut: "Sign out",
    menu: "Menu",
    switchLanguage: "عربي",
    switchLanguageAria: "التصفح بالعربي",
    schoolsCount: (n) => `${n} ${n === 1 ? "school" : "schools"}`,
    footerTagline:
      "Compare English language schools, apply, and track the whole journey from first search to first day of class.",
    footerNav: "Footer",
    footerCompliance:
      "Bridge Knowledge is an independent platform, not a government authority: it does not grant visas or issue government approvals. Accreditations shown against a school are that school's own claims, not something we verify.",
  },
  ar: {
    brand: "بريدج نولدج",
    primaryNav: "القائمة الرئيسية",
    destinations: "الوجهات",
    allDestinations: "كل الوجهات",
    courses: "الدورات",
    allCourses: "كل الدورات",
    findSchool: "ابحث عن معهد",
    dashboard: "لوحتي",
    schoolApplications: "الطلبات",
    signIn: "تسجيل الدخول",
    createAccount: "إنشاء حساب",
    signOut: "تسجيل الخروج",
    menu: "القائمة",
    switchLanguage: "English",
    switchLanguageAria: "Browse in English",
    schoolsCount: (n) =>
      arabicCount(n, {
        one: "معهد واحد",
        two: "معهدان",
        few: "معاهد",
        many: "معهدًا",
        singular: "معهد",
      }),
    footerTagline:
      "قارن بين معاهد اللغة الإنجليزية، وقدّم طلبك، وتابع رحلتك كاملة من أول بحث إلى أول يوم دراسة.",
    footerNav: "روابط الموقع",
    footerCompliance:
      "بريدج نولدج منصة مستقلة وليست جهة حكومية، فهي لا تمنح التأشيرات ولا تصدر أي موافقات حكومية. والاعتمادات الظاهرة لكل معهد هي ما يذكره المعهد عن نفسه، ولا نتحقق منها بشكل مستقل.",
  },
} satisfies Record<Locale, SiteCopy>;
