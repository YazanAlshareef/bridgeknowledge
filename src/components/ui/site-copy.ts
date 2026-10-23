import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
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
  /** The site's one-sentence description: the default meta description. */
  siteDescription: string;
  /** What the share card says, for its `alt` (the card's own text is English). */
  shareCardAlt: string;
  primaryNav: string;
  destinations: string;
  allDestinations: string;
  courses: string;
  allCourses: string;
  findSchool: string;
  howItWorks: string;
  dashboard: string;
  schoolClaims: string;
  schoolApplications: string;
  signIn: string;
  createAccount: string;
  signOut: string;
  menu: string;
  skipToContent: string;
  account: string;
  /** Visually hidden, on the account trigger, when a message is unread. */
  newMessages: string;
  /** The visible short label of the header's saved-schools link. */
  saved: string;
  /** Accessible name of that link. `count` is 0 when nothing is saved. */
  savedAria: (count: number) => string;
  /** Column headings in the footer. */
  footerDiscover: string;
  /** Footer "Help" column: where a visitor asks, as opposed to browses. */
  footerHelp: string;
  helpSupport: string;
  helpVisa: string;
  helpAdvisor: string;
  helpComplaint: string;
  savedSchools: string;
  footerAccount: string;
  footerLanguage: string;
  footerLegal: string;
  privacyNotice: string;
  termsOfUse: string;
  cookieNotice: string;
  privacyRequests: string;
  copyright: (year: number) => string;
  notFoundTitle: string;
  notFoundBody: string;
  goHome: string;
  loading: string;
  /** Label naming the OTHER language — the one a click switches to. */
  switchLanguage: string;
  switchLanguageAria: string;
  /** Said by a screen reader after a switch, in the NEW language. */
  languageChanged: string;
  schoolsCount: (n: number) => string;
  footerTagline: string;
  footerNav: string;
  footerCompliance: string;
}

export const SITE_COPY = {
  en: {
    brand: "Bridge Knowledge",
    shareCardAlt:
      "Bridge Knowledge: find, compare and apply to English language schools",
    siteDescription:
      "Find, compare and apply to English language schools, and manage the whole journey from first search to first day of class.",
    primaryNav: "Primary",
    destinations: "Destinations",
    allDestinations: "All destinations",
    courses: "Courses",
    allCourses: "All courses",
    findSchool: "Find a school",
    howItWorks: "How it works",
    dashboard: "Dashboard",
    schoolClaims: "School claims",
    schoolApplications: "Applications",
    signIn: "Sign in",
    createAccount: "Create account",
    signOut: "Sign out",
    menu: "Menu",
    skipToContent: "Skip to content",
    account: "Account",
    newMessages: "New messages",
    saved: "Saved",
    savedAria: (count) =>
      count > 0 ? `Saved schools, ${count}` : "Saved schools",
    footerDiscover: "Discover",
    footerHelp: "Help",
    helpSupport: "Help and support",
    helpVisa: "Visa guidance",
    helpAdvisor: "Find a school with the advisor",
    helpComplaint: "Make a complaint",
    savedSchools: "Saved schools",
    footerAccount: "Account",
    footerLanguage: "Language",
    footerLegal: "Legal",
    privacyNotice: "Privacy notice",
    termsOfUse: "Terms of use",
    cookieNotice: "Cookie notice",
    privacyRequests: "Privacy requests",
    copyright: (year) => `© ${year} Bridge Knowledge`,
    notFoundTitle: "We couldn't find that page",
    notFoundBody:
      "The link may be out of date, or the address may have a typo. You can search for a school or go back to the homepage.",
    goHome: "Go to the homepage",
    loading: "Loading…",
    switchLanguage: "العربية",
    switchLanguageAria: "التصفح بالعربية",
    languageChanged: "Language changed to English.",
    schoolsCount: (n) => `${n} ${n === 1 ? "school" : "schools"}`,
    footerTagline:
      "Compare English language schools, apply, and track the whole journey from first search to first day of class.",
    footerNav: "Footer",
    footerCompliance:
      "Bridge Knowledge is an independent platform, not a government authority: it does not grant visas or issue government approvals. Accreditations shown against a school are that school's own claims, not something we verify.",
  },
  ar: {
    brand: "بريدج نولدج",
    shareCardAlt:
      "بريدج نولدج: ابحث عن معاهد اللغة الإنجليزية، وقارن بينها، وقدّم طلبك",
    siteDescription:
      "ابحث عن معاهد اللغة الإنجليزية، وقارن بينها، وقدّم طلبك، وتابع مسارك كاملًا من أول بحث إلى أول يوم دراسة.",
    primaryNav: "القائمة الرئيسية",
    destinations: "الوجهات",
    allDestinations: "كل الوجهات",
    courses: "الدورات",
    allCourses: "كل الدورات",
    findSchool: "ابحث عن معهد",
    howItWorks: "كيف نشتغل",
    dashboard: "لوحتي",
    schoolClaims: "طلبات إدارة صفحات المعاهد",
    schoolApplications: "الطلبات",
    signIn: "تسجيل الدخول",
    createAccount: "إنشاء حساب",
    signOut: "تسجيل الخروج",
    menu: "القائمة",
    skipToContent: "انتقل إلى المحتوى",
    account: "حسابي",
    newMessages: "رسائل جديدة",
    saved: "المحفوظة",
    savedAria: (count) =>
      count > 0 ? `المعاهد المحفوظة، ${count}` : "المعاهد المحفوظة",
    footerDiscover: "استكشف",
    footerHelp: "المساعدة",
    helpSupport: "المساعدة والدعم",
    helpVisa: "إرشادات التأشيرة",
    helpAdvisor: "ابحث عن معهد مع المساعد الذكي",
    helpComplaint: "تقديم شكوى",
    savedSchools: "المعاهد المحفوظة",
    footerAccount: "الحساب",
    footerLanguage: "اللغة",
    footerLegal: "معلومات قانونية",
    privacyNotice: "إشعار الخصوصية",
    termsOfUse: "شروط الاستخدام",
    cookieNotice: "إشعار الكوكيز",
    privacyRequests: "طلبات الخصوصية",
    copyright: (year) => `© ${year} بريدج نولدج`,
    notFoundTitle: "ما لقينا هالصفحة",
    notFoundBody:
      "ممكن الرابط قديم أو فيه خطأ في العنوان. تقدر تبحث عن معهد أو ترجع للصفحة الرئيسية.",
    goHome: "ارجع للصفحة الرئيسية",
    loading: "جارٍ التحميل…",
    switchLanguage: "English",
    switchLanguageAria: "Browse in English",
    languageChanged: "تم تغيير اللغة إلى العربية.",
    schoolsCount: (n) => arabicCount(n, ARABIC_NOUNS.school),
    footerTagline:
      "قارن بين معاهد اللغة الإنجليزية، وقدّم طلبك، وتابع مسار طلبك كاملًا من أول بحث إلى أول يوم دراسة.",
    footerNav: "روابط الموقع",
    footerCompliance:
      "بريدج نولدج منصة مستقلة وليست جهة حكومية، فهي لا تمنح التأشيرات ولا تصدر أي موافقات حكومية. والاعتمادات الظاهرة لكل معهد هي ما يذكره المعهد عن نفسه، ولا نتحقق منها بشكل مستقل.",
  },
} satisfies Record<Locale, SiteCopy>;
