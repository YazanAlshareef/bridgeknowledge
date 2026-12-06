import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import type { Locale } from "@/lib/locale";

/**
 * Words for the pages an email link opens (D-0073): asking for a password
 * reset, choosing a new password, and confirming an email address. The
 * Arabic needs the same native read as the rest of the site.
 */
export const ACCOUNT_EMAIL_COPY = {
  en: {
    forgotTitle: "Reset your password",
    forgotLead:
      "Enter the email address of your account and we will send you a link to choose a new password.",
    email: "Email",
    emailRequired: "Enter your email address.",
    emailInvalid: "Enter an email address like name@example.com.",
    sendLink: "Send the link",
    sentTitle: "Check your email",
    sent: (minutes: number) =>
      `If an account uses that address, a link to reset its password is on its way. It works once, for ${minutes} minutes. If nothing arrives in a few minutes, check your spam folder.`,
    backToSignIn: "Back to sign in",

    resetTitle: "Choose a new password",
    resetLead:
      "Every device signed in to your account will be signed out, and you will sign in again with the new password.",
    newPassword: "New password",
    passwordHint:
      "At least 10 characters. A few ordinary words you will remember beats a short one with symbols in it.",
    passwordRequired: "Enter a new password.",
    passwordTooShort: "Use at least 10 characters.",
    savePassword: "Save the new password",
    resetDoneTitle: "Your password is changed",
    resetDone: "Sign in with your new password.",
    signIn: "Sign in",

    verifyTitle: "Confirm your email address",
    verifyLead:
      "Confirm this address so we can send you notices about your account and applications.",
    confirm: "Confirm my email",
    verifiedTitle: "Your email is confirmed",
    verified: "We will send notices about your account to this address.",
    toDashboard: "Go to your dashboard",

    missingLink:
      "This page needs the link from your email. Open the link again, or ask for a new one.",
    linkInvalid:
      "This link has expired or has already been used. Ask for a new one.",
    askAgain: "Ask for a new link",
    rateLimited: "Too many attempts. Wait a while and try again.",
    unavailable:
      "Email is not available right now. Try again later, or contact us.",
    genericError: "Something went wrong. Please try again.",
    networkError: "Could not reach the server. Check your connection.",
    working: "Working…",

    noticeTitle: "Confirm your email address",
    notice:
      "We send notices about applications and messages only to a confirmed address. Open the link we emailed you when you signed up.",
    resend: "Send the email again",
    resent: "Sent. Check your inbox and spam folder.",
  },
  ar: {
    forgotTitle: "إعادة تعيين كلمة المرور",
    forgotLead:
      "أدخل البريد الإلكتروني لحسابك وسنرسل لك رابطًا لاختيار كلمة مرور جديدة.",
    email: "البريد الإلكتروني",
    emailRequired: "أدخل بريدك الإلكتروني.",
    emailInvalid: "أدخل بريدًا إلكترونيًا مثل name@example.com.",
    sendLink: "إرسال الرابط",
    sentTitle: "تحقّق من بريدك الإلكتروني",
    sent: (minutes: number) =>
      `إذا كان هناك حساب بهذا البريد، فرابط إعادة تعيين كلمة المرور في الطريق إليك. يعمل الرابط مرة واحدة لمدة ${arabicCount(minutes, ARABIC_NOUNS.minute, { oblique: true })}. إذا لم يصلك خلال دقائق، فتحقّق من مجلد البريد غير المرغوب فيه.`,
    backToSignIn: "العودة إلى تسجيل الدخول",

    resetTitle: "اختر كلمة مرور جديدة",
    resetLead:
      "سيتم تسجيل الخروج من جميع الأجهزة المتصلة بحسابك، وستسجّل الدخول من جديد بكلمة المرور الجديدة.",
    newPassword: "كلمة المرور الجديدة",
    passwordHint:
      "10 أحرف على الأقل. بضع كلمات عادية تتذكرها أفضل من كلمة قصيرة مليئة بالرموز.",
    passwordRequired: "أدخل كلمة مرور جديدة.",
    passwordTooShort: "استخدم 10 أحرف على الأقل.",
    savePassword: "حفظ كلمة المرور الجديدة",
    resetDoneTitle: "تم تغيير كلمة المرور",
    resetDone: "سجّل الدخول بكلمة المرور الجديدة.",
    signIn: "تسجيل الدخول",

    verifyTitle: "تأكيد بريدك الإلكتروني",
    verifyLead:
      "أكّد هذا البريد حتى نتمكن من إرسال إشعارات حسابك وطلباتك إليه.",
    confirm: "تأكيد البريد الإلكتروني",
    verifiedTitle: "تم تأكيد بريدك الإلكتروني",
    verified: "سنرسل إشعارات حسابك إلى هذا البريد.",
    toDashboard: "الذهاب إلى لوحتك",

    missingLink:
      "تحتاج هذه الصفحة إلى الرابط الموجود في بريدك. افتح الرابط مرة أخرى أو اطلب رابطًا جديدًا.",
    linkInvalid: "انتهت صلاحية هذا الرابط أو سبق استخدامه. اطلب رابطًا جديدًا.",
    askAgain: "طلب رابط جديد",
    rateLimited: "محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
    unavailable:
      "البريد الإلكتروني غير متاح حاليًا. حاول لاحقًا أو تواصل معنا.",
    genericError: "حدث خطأ ما. حاول مرة أخرى.",
    networkError: "تعذّر الوصول إلى الخادم. تحقّق من اتصالك.",
    working: "جارٍ العمل…",

    noticeTitle: "أكّد بريدك الإلكتروني",
    notice:
      "نرسل إشعارات الطلبات والرسائل إلى البريد المؤكَّد فقط. افتح الرابط الذي أرسلناه إليك عند التسجيل.",
    resend: "إرسال البريد مرة أخرى",
    resent: "تم الإرسال. تحقّق من صندوق الوارد ومجلد البريد غير المرغوب فيه.",
  },
} satisfies Record<Locale, unknown>;

export type AccountEmailCopy = (typeof ACCOUNT_EMAIL_COPY)["en"];
