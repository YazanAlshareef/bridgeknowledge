import type { PUBLIC_REGISTRATION_ROLES } from "@/server/domain/enums";
import type { Locale } from "@/lib/locale";

type RegistrationRole = (typeof PUBLIC_REGISTRATION_ROLES)[number];

/**
 * Words for sign-in and registration, in both product locales.
 *
 * Server error messages are English (they come from the services). The ones
 * a visitor meets in normal use are translated by error code in
 * `errorByCode`; anything else is shown with the server's English detail.
 */
export const AUTH_COPY = {
  en: {
    signInTitle: "Sign in",
    registerTitle: "Create an account",
    registerLead:
      "Saving schools and starting an application both need an account. Browsing does not.",
    registerDescription:
      "Create a Bridge Knowledge account to save schools and track an application.",
    noAccount: "No account yet?",
    createOne: "Create one",
    haveAccount: "Already have an account?",
    signInLink: "Sign in",
    privacy:
      "We collect only what an application needs. Bridge Knowledge is an independent platform, not a government authority: it does not grant visas or issue government approvals.",
    whoIsSigningUp: "Who is signing up?",
    roles: {
      student: "I am the student",
      parent: "I am a parent or guardian",
      agent: "I am a counsellor or agency",
      school: "I represent a school",
    } satisfies Record<RegistrationRole, string>,
    whichSchool: "Which school are you representing?",
    selectSchool: "Select a school",
    claimNote:
      "Any Bridge Knowledge account can currently claim a listed school. A second colleague at the same school can register and join it too.",
    firstName: "First name",
    lastName: "Last name",
    email: "Email",
    password: "Password",
    passwordHint:
      "At least 10 characters. A few ordinary words you will remember beats a short one with symbols in it.",
    working: "Working…",
    createAccount: "Create account",
    signIn: "Sign in",
    genericError: "Something went wrong. Please try again.",
    networkError: "Could not reach the server. Check your connection.",
    errorByCode: {} as Partial<Record<string, string>>,
  },
  ar: {
    signInTitle: "تسجيل الدخول",
    registerTitle: "إنشاء حساب",
    registerLead:
      "تحتاج حساب عشان تحفظ المعاهد وتبدأ طلبك. التصفح ما يحتاج حساب.",
    registerDescription:
      "أنشئ حسابك في بريدج نولدج عشان تحفظ المعاهد وتتابع طلبك.",
    noAccount: "ما عندك حساب؟",
    createOne: "أنشئ حساب",
    haveAccount: "عندك حساب؟",
    signInLink: "سجّل دخولك",
    privacy:
      "نجمع بس اللي يحتاجه الطلب. بريدج نولدج منصة مستقلة وليست جهة حكومية، فهي لا تمنح التأشيرات ولا تصدر أي موافقات حكومية.",
    whoIsSigningUp: "مين اللي يسجّل؟",
    roles: {
      student: "أنا الطالب",
      parent: "أنا ولي أمر",
      agent: "أنا مستشار أو وكالة",
      school: "أنا أمثّل معهد",
    } satisfies Record<RegistrationRole, string>,
    whichSchool: "أي معهد تمثّل؟",
    selectSchool: "اختر المعهد",
    claimNote:
      "حاليًا أي حساب في بريدج نولدج يقدر يربط نفسه بمعهد معروض، وزميلك في نفس المعهد يقدر يسجّل وينضم له بعد.",
    firstName: "الاسم الأول",
    lastName: "اسم العائلة",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    passwordHint:
      "على الأقل 10 أحرف. كم كلمة عادية تتذكرها أفضل من كلمة قصيرة فيها رموز.",
    working: "لحظات…",
    createAccount: "أنشئ الحساب",
    signIn: "سجّل الدخول",
    genericError: "صار خطأ، حاول مرة ثانية.",
    networkError: "ما قدرنا نوصل للخادم. تأكد من اتصالك.",
    // The errors a visitor meets in normal use. Keyed by the API's error
    // code, which is stable, rather than by its English wording.
    errorByCode: {
      unauthenticated: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
      conflict: "فيه حساب مسجّل بهذا البريد الإلكتروني.",
      rate_limited: "محاولات كثيرة. انتظر شوي وحاول مرة ثانية.",
    } as Partial<Record<string, string>>,
  },
} satisfies Record<Locale, unknown>;

export type AuthCopy = (typeof AUTH_COPY)[Locale];
