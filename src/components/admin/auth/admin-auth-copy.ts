import type { Locale } from "@/lib/locale";

/**
 * Words for the administrator sign-in, enrolment and bootstrap, in both
 * product locales (D-0052). Nothing here claims anything about verification or
 * compliance: it says what the page does and what to do next.
 *
 * Every Arabic string is on the native-read list in `docs/TASKS.md`.
 */
export const ADMIN_AUTH_COPY = {
  en: {
    metaLogin: "Administrator sign-in",
    metaBootstrap: "Create the first administrator",
    loginTitle: "Administrator sign-in",
    loginLead:
      "For Bridge Knowledge administrators only. Schools, students and parents sign in on the main sign-in page.",
    backToMain: "Back to the main sign-in",
    email: "Email",
    password: "Password",
    continue: "Continue",
    working: "Working…",
    signIn: "Sign in",

    codeTitle: "Enter your code",
    codeLead:
      "Open your authenticator app and enter the 6-digit code for Bridge Knowledge. If you lost the app, enter one of your recovery codes instead.",
    codeLabel: "Authenticator code or recovery code",
    codeHint: "A 6-digit code, or a recovery code like abcd-efgh-2345.",
    startAgain: "Start again",

    enrolTitle: "Set up your authenticator",
    enrolLead:
      "Administrator accounts need a second step at every sign-in. Set up an authenticator app on your phone now. It takes about two minutes.",
    enrolSteps: [
      "Install an authenticator app on your phone. Any app that makes time-based one-time codes will do.",
      "In the app, add an account and choose to enter a key by hand. Type the key below. Choose the time-based type.",
      "Type the 6-digit code the app shows for Bridge Knowledge, then press Confirm.",
    ],
    keyLabel: "Your key",
    keyNote:
      "Keep this key private. Anyone with it can make your codes. It is shown only on this page.",
    linkLabel: "On this phone? Open it in your authenticator app",
    enrolCodeLabel: "Code from the app",
    confirm: "Confirm",
    loadingKey: "Preparing your key…",

    recoveryTitle: "Save your recovery codes",
    recoveryLead:
      "If you lose your phone, each of these codes lets you sign in once, in place of an authenticator code. They are shown only now.",
    recoveryWarn:
      "Print them or keep them in a password manager. Anyone who has a code and your password can sign in as you.",
    recoveryList: "Your 10 recovery codes",
    copyAll: "Copy all",
    copied: "Copied.",
    print: "Print",
    savedCheck: "I have saved my recovery codes",
    goToSignIn: "Go to sign-in",
    afterEnrol:
      "Authenticator set up. Sign in now with your password and a code from the app.",

    bootstrapTitle: "Create the first administrator",
    bootstrapLead:
      "Use this once, to turn an account you have already registered on this site into the first administrator. It stops working as soon as an administrator exists.",
    bootstrapEmail: "Email of your account",
    bootstrapPassword: "Password of that account",
    bootstrapToken: "Setup token",
    bootstrapTokenHint:
      "The ADMIN_BOOTSTRAP_TOKEN value from the site's settings.",
    bootstrapSubmit: "Create administrator",
    bootstrapNext:
      "Your account is now an administrator. Next, set up your authenticator. You will sign in again afterwards.",

    emailRequired: "Enter your email address.",
    passwordRequired: "Enter your password.",
    codeRequired: "Enter the code.",
    tokenRequired: "Enter the setup token.",

    genericError: "Something went wrong. Please try again.",
    networkError: "Could not reach the server. Check your connection.",
    errors: {
      unauthenticated: "The email or password is incorrect.",
      rate_limited: "Too many attempts. Wait a while and try again.",
      forbidden: "This was not allowed.",
      not_found: "This page is not available.",
      validation_failed: "Check what you entered and try again.",
      admin_2fa_not_configured:
        "Administrator sign-in is not set up on this server yet. The site owner needs to set ADMIN_2FA_KEY.",
      admin_2fa_unreadable:
        "This account's authenticator cannot be read. The site owner can reset it with the reset command.",
      challenge_expired: "This sign-in has expired. Start again.",
      code_invalid: "That code is not valid. Check the app and try again.",
      already_enrolled:
        "An authenticator is already set up for this account. Sign in with a code from it.",
    } as Partial<Record<string, string>>,
    bootstrapErrors: {
      unauthenticated: "The email, password or setup token is incorrect.",
    } as Partial<Record<string, string>>,
  },
  ar: {
    metaLogin: "دخول المشرفين",
    metaBootstrap: "إنشاء أول مشرف",
    loginTitle: "دخول المشرفين",
    loginLead:
      "لمشرفي بريدج نولدج فقط. المعاهد والطلاب وأولياء الأمور يسجّلون دخولهم من صفحة الدخول الرئيسية.",
    backToMain: "الرجوع إلى صفحة الدخول الرئيسية",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    continue: "تابع",
    working: "لحظات…",
    signIn: "سجّل الدخول",

    codeTitle: "اكتب الرمز",
    codeLead:
      "افتح تطبيق المصادقة واكتب الرمز المكوّن من 6 أرقام الخاص ببريدج نولدج. إذا ضاع منك التطبيق، اكتب واحد من رموز الاسترداد بدله.",
    codeLabel: "رمز المصادقة أو رمز الاسترداد",
    codeHint: "رمز من 6 أرقام، أو رمز استرداد مثل abcd-efgh-2345.",
    startAgain: "ابدأ من جديد",

    enrolTitle: "جهّز تطبيق المصادقة",
    enrolLead:
      "حسابات المشرفين تحتاج خطوة ثانية عند كل دخول. جهّز تطبيق مصادقة على جوالك الحين. ياخذ دقيقتين تقريباً.",
    enrolSteps: [
      "نزّل تطبيق مصادقة على جوالك. أي تطبيق يعطي رموز مؤقتة مرتبطة بالوقت يكفي.",
      "في التطبيق، أضف حساب واختر إدخال المفتاح يدوياً. اكتب المفتاح اللي تحت، واختر النوع المرتبط بالوقت.",
      "اكتب الرمز المكوّن من 6 أرقام اللي يظهره التطبيق لبريدج نولدج، وبعدين اضغط تأكيد.",
    ],
    keyLabel: "مفتاحك",
    keyNote:
      "خلّ هذا المفتاح سرّي. أي أحد يملكه يقدر يصنع رموزك. يظهر في هذه الصفحة فقط.",
    linkLabel: "على نفس الجوال؟ افتحه في تطبيق المصادقة",
    enrolCodeLabel: "الرمز من التطبيق",
    confirm: "تأكيد",
    loadingKey: "نجهّز مفتاحك…",

    recoveryTitle: "احفظ رموز الاسترداد",
    recoveryLead:
      "إذا ضاع جوالك، كل رمز من هذي الرموز يخليك تدخل مرة وحدة بدل رمز المصادقة. تظهر لك الحين فقط.",
    recoveryWarn:
      "اطبعها أو احفظها في مدير كلمات مرور. أي أحد عنده رمز وكلمة مرورك يقدر يدخل باسمك.",
    recoveryList: "رموز الاسترداد العشرة",
    copyAll: "انسخ الكل",
    copied: "تم النسخ.",
    print: "اطبع",
    savedCheck: "حفظت رموز الاسترداد",
    goToSignIn: "اذهب إلى تسجيل الدخول",
    afterEnrol:
      "تم تجهيز المصادقة. سجّل دخولك الحين بكلمة المرور ورمز من التطبيق.",

    bootstrapTitle: "إنشاء أول مشرف",
    bootstrapLead:
      "استخدم هذي الصفحة مرة وحدة، عشان تحوّل حساب سجّلته في الموقع إلى أول مشرف. تتوقف عن العمل أول ما يصير فيه مشرف.",
    bootstrapEmail: "بريد حسابك",
    bootstrapPassword: "كلمة مرور الحساب",
    bootstrapToken: "رمز الإعداد",
    bootstrapTokenHint: "قيمة ADMIN_BOOTSTRAP_TOKEN من إعدادات الموقع.",
    bootstrapSubmit: "أنشئ المشرف",
    bootstrapNext:
      "حسابك الحين مشرف. الخطوة الجاية تجهيز تطبيق المصادقة، وبعدها تسجّل دخولك من جديد.",

    emailRequired: "اكتب بريدك الإلكتروني.",
    passwordRequired: "اكتب كلمة المرور.",
    codeRequired: "اكتب الرمز.",
    tokenRequired: "اكتب رمز الإعداد.",

    genericError: "صار خطأ، حاول مرة ثانية.",
    networkError: "ما قدرنا نوصل للخادم. تأكد من اتصالك.",
    errors: {
      unauthenticated: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
      rate_limited: "محاولات كثيرة. انتظر شوي وحاول مرة ثانية.",
      forbidden: "هذا الإجراء غير مسموح.",
      not_found: "هذي الصفحة غير متاحة.",
      validation_failed: "راجع اللي كتبته وحاول مرة ثانية.",
      admin_2fa_not_configured:
        "دخول المشرفين غير مفعّل على هذا الخادم بعد. صاحب الموقع لازم يضبط ADMIN_2FA_KEY.",
      admin_2fa_unreadable:
        "ما نقدر نقرأ مصادقة هذا الحساب. صاحب الموقع يقدر يعيد ضبطها بأمر إعادة الضبط.",
      challenge_expired: "انتهت صلاحية هذا الدخول. ابدأ من جديد.",
      code_invalid: "الرمز غير صحيح. تأكد من التطبيق وحاول مرة ثانية.",
      already_enrolled: "فيه تطبيق مصادقة مجهّز لهذا الحساب. ادخل برمز منه.",
    } as Partial<Record<string, string>>,
    bootstrapErrors: {
      unauthenticated:
        "البريد الإلكتروني أو كلمة المرور أو رمز الإعداد غير صحيح.",
    } as Partial<Record<string, string>>,
  },
} satisfies Record<Locale, unknown>;

export type AdminAuthCopy = (typeof ADMIN_AUTH_COPY)[Locale];

/** The public sign-in's words for the two refusals an administrator or agency meets there. */
export const PUBLIC_SIGN_IN_REFUSALS = {
  en: {
    use_admin_sign_in: {
      text: "Administrators sign in on a separate page.",
      linkText: "Go to administrator sign-in",
      href: "/admin/login",
    },
    agency_paused: {
      text: "Agency accounts are paused for now. Contact support to find out more.",
      linkText: "Contact support",
      href: "/support",
    },
  },
  ar: {
    use_admin_sign_in: {
      text: "المشرفون يسجّلون دخولهم من صفحة مستقلة.",
      linkText: "اذهب إلى دخول المشرفين",
      href: "/admin/login",
    },
    agency_paused: {
      text: "حسابات الوكالات متوقفة حالياً. تواصل مع الدعم لمعرفة المزيد.",
      linkText: "تواصل مع الدعم",
      href: "/support",
    },
  },
} satisfies Record<
  Locale,
  Record<string, { text: string; linkText: string; href: string }>
>;
