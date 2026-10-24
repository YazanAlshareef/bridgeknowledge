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
    signInDescription:
      "Sign in to your Bridge Knowledge account to see your saved schools and applications.",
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
    // `agent` is dormant (D-0052): agency sign-up is closed, so the form does
    // not list it, but the key stays so the type remains exhaustive if the
    // switch (`AGENCY_SIGN_IN_ENABLED`) is turned back on.
    roles: {
      student: "I am the student",
      parent: "I am a parent or guardian",
      agent: "I am a counsellor or agency",
      school: "I represent a school",
    } satisfies Record<RegistrationRole, string>,
    claimNote:
      "Before you can see applications, Bridge Knowledge confirms with the school that this account belongs to it. Colleagues at the same school can register and claim it too.",
    firstName: "First name",
    lastName: "Last name",
    email: "Email",
    password: "Password",
    passwordHint:
      "At least 10 characters. A few ordinary words you will remember beats a short one with symbols in it.",
    working: "Working…",
    createAccount: "Create account",
    signIn: "Sign in",
    // Static, so it is the same for everyone: the sign-in never says whether
    // an account is an administrator's (D-0052).
    adminHint: "Bridge Knowledge administrator?",
    adminLink: "Sign in on the administrator page",
    genericError: "Something went wrong. Please try again.",
    networkError: "Could not reach the server. Check your connection.",
    errorByCode: {} as Partial<Record<string, string>>,
    // Field-level messages, shown beside the field they are about.
    firstNameRequired: "Enter your first name.",
    lastNameRequired: "Enter your last name.",
    emailRequired: "Enter your email address.",
    emailInvalid: "Enter an email address like name@example.com.",
    emailTaken: "An account with that email already exists.",
    passwordRequired: "Enter your password.",
    passwordTooShort: "Use at least 10 characters.",
    schoolRequired: "Choose the school you represent.",
    termsRequired: "Tick the box to agree before you create an account.",
    botCheck: "The form could not be sent. Reload the page and try again.",
    agreeBefore: "I agree to the ",
    termsLink: "terms of use",
    agreeBetween: " and the ",
    privacyLink: "privacy notice",
    agreeAfter: ".",
    childNote:
      "If the student is under 18, please create the account together with a parent or guardian.",
    // The ink panel beside the form on a wide screen: three plain facts about
    // what the account is, each true of the product today.
    panelLabel: "About your account",
    howItWorksLink: "How Bridge Knowledge works",
    loginPanelTitle: "Your account keeps your place",
    loginPanel: [
      "Schools you have saved, ready to compare.",
      "Your applications, and where each one stands.",
      "Messages between you and a school about an application.",
    ],
    registerPanelTitle: "What an account is for",
    registerPanel: [
      "Schools you save stay on your account, ready to compare later.",
      "Each school reviews your application itself, on its own dashboard.",
      "A parent is linked to a student only when the student accepts.",
    ],
  },
  ar: {
    signInTitle: "تسجيل الدخول",
    signInDescription:
      "سجّل الدخول إلى حسابك في بريدج نولدج لترى معاهدك المحفوظة وطلباتك.",
    registerTitle: "إنشاء حساب",
    registerLead:
      "تحتاج حساب عشان تحفظ المعاهد وتبدأ طلبك. التصفح ما يحتاج حساب.",
    registerDescription:
      "أنشئ حسابك في بريدج نولدج عشان تحفظ المعاهد وتتابع طلبك.",
    noAccount: "ما عندك حساب؟",
    createOne: "أنشئ حسابًا",
    haveAccount: "عندك حساب؟",
    signInLink: "سجّل دخولك",
    privacy:
      "نجمع بس اللي يحتاجه الطلب. بريدج نولدج منصة مستقلة وليست جهة حكومية، فهي لا تمنح التأشيرات ولا تصدر أي موافقات حكومية.",
    whoIsSigningUp: "نوع الحساب",
    roles: {
      student: "حساب طالب",
      parent: "حساب ولي أمر",
      agent: "حساب مستشار تعليمي أو وكالة",
      school: "حساب معهد",
    } satisfies Record<RegistrationRole, string>,
    claimNote:
      "قبل أن ترى الطلبات، تتأكد بريدج نولدج من المعهد أن هذا الحساب تابع له. ويمكن لزملائك في المعهد نفسه التسجيل وطلب إدارة صفحته أيضًا.",
    firstName: "الاسم الأول",
    lastName: "اسم العائلة",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    passwordHint:
      "على الأقل 10 أحرف. بضع كلمات عادية تتذكرها أفضل من كلمة قصيرة فيها رموز.",
    working: "لحظات…",
    createAccount: "أنشئ الحساب",
    signIn: "سجّل الدخول",
    adminHint: "مشرف في بريدج نولدج؟",
    adminLink: "سجّل دخولك من صفحة المشرفين",
    genericError: "صار خطأ، حاول مرة ثانية.",
    networkError: "ما قدرنا نوصل للخادم. تأكد من اتصالك.",
    // Field-level messages, shown beside the field they are about.
    firstNameRequired: "اكتب اسمك الأول.",
    lastNameRequired: "اكتب اسم العائلة.",
    emailRequired: "اكتب بريدك الإلكتروني.",
    emailInvalid: "اكتب بريد إلكتروني صحيح، مثل name@example.com.",
    emailTaken: "فيه حساب مسجّل بهذا البريد الإلكتروني.",
    passwordRequired: "اكتب كلمة المرور.",
    passwordTooShort: "استخدم 10 أحرف على الأقل.",
    schoolRequired: "اختر المعهد اللي تمثّله.",
    termsRequired: "ضع علامة في المربع للموافقة قبل إنشاء الحساب.",
    botCheck: "تعذّر إرسال النموذج. حدّث الصفحة وحاول مرة ثانية.",
    agreeBefore: "أوافق على ",
    termsLink: "شروط الاستخدام",
    agreeBetween: " و",
    privacyLink: "إشعار الخصوصية",
    agreeAfter: ".",
    childNote:
      "إذا كان الطالب أقل من 18 سنة، نرجو أن يُنشأ الحساب بمشاركة أحد والديه أو ولي أمره.",
    // The ink panel beside the form on a wide screen.
    panelLabel: "عن حسابك",
    howItWorksLink: "كيف تشتغل بريدج نولدج",
    loginPanelTitle: "حسابك يحفظ لك مكانك",
    loginPanel: [
      "المعاهد اللي حفظتها، جاهزة للمقارنة.",
      "طلباتك، ووين وصل كل واحد منها.",
      "الرسائل بينك وبين المعهد عن أي طلب.",
    ],
    registerPanelTitle: "ليش الحساب؟",
    registerPanel: [
      "المعاهد اللي تحفظها تظل في حسابك، وتقارن بينها بعدين.",
      "كل معهد يراجع طلبك بنفسه، من لوحته.",
      "ولي الأمر ما يتربط بحساب الطالب إلا إذا وافق الطالب.",
    ],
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
