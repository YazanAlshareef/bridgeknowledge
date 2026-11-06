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
    codeHint:
      "A 6-digit code, or a recovery code like \u2066abcd-efgh-2345\u2069",
    startAgain: "Start again",

    enrolmentCodeTitle: "Enter your enrolment code",
    enrolmentCodeLead:
      "To set up an authenticator, enter the one-time enrolment code the site owner gave you. It lasts 24 hours and keeps working until you finish setting up, so if you are interrupted you can use the same code again.",
    enrolmentCodeBootstrap:
      "Creating the first administrator? You do not need a code. Go back to the setup page and enter the same details again.",
    enrolmentCodeBootstrapLink: "Open the setup page",
    enrolmentCodeLabel: "Enrolment code",
    enrolmentCodeHint: "Looks like \u2066abcde-fghjk-mnpqr-stuvw\u2069",
    enrolmentCodeSubmit: "Continue",

    enrolTitle: "Set up your authenticator",
    enrolLead:
      "Administrator accounts need a second step at every sign-in. Set up an authenticator app on your phone now.",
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
    recoveryList: "Your {count} recovery codes",
    copyAll: "Copy all",
    copied: "Copied.",
    print: "Print",
    savedCheck: "I have saved my recovery codes",
    goToSignIn: "Go to sign-in",
    afterEnrol:
      "Authenticator set up. Wait for the app to show a new code (the one you just used will not work again), then sign in with your password and that code.",
    copyFailed: "Could not copy. Select the codes and copy them by hand.",

    bootstrapTitle: "Create the first administrator",
    bootstrapStepTitle: "Finish setting up the first administrator",
    bootstrapLead:
      "Use this once, to turn an account you have already registered on this site into the first administrator. It stops working once that administrator has set up an authenticator. If setup was interrupted, enter the same details again within 24 hours to carry on.",
    bootstrapEmail: "Email of your account",
    bootstrapPassword: "Password of that account",
    bootstrapToken: "Setup token",
    bootstrapTokenHint: "The setup token the site owner gave you.",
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
      unavailable:
        "Administrator sign-in is unavailable. Contact the site owner.",
      too_many_passwords:
        "Too many sign-in attempts. Wait 15 minutes to an hour and try again.",
      too_many_codes:
        "Too many wrong codes. Wait 10 minutes to an hour and try again.",
      too_many_attempts: "Too many attempts. Wait a while and try again.",
      totp_locked:
        "Too many wrong codes on this account. Use a recovery code instead, or wait up to 24 hours.",
      too_many_bootstrap:
        "Too many attempts to create the first administrator. Wait up to an hour and try again.",
      challenge_expired: "This sign-in has expired. Start again.",
      code_invalid: "That code is not valid. Check the app and try again.",
      code_replayed:
        "That code was just used. Wait for the app to show a new one.",
      enrolment_code_invalid:
        "That enrolment code is not valid: it may be mistyped, already used to finish setup, or expired (they last 24 hours). Ask the site owner for a new one, or, if you are creating the first administrator, use the setup page.",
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
    codeHint: "رمز من 6 أرقام، أو رمز استرداد مثل \u2066abcd-efgh-2345\u2069",
    startAgain: "ابدأ من جديد",

    enrolmentCodeTitle: "اكتب رمز التفعيل",
    enrolmentCodeLead:
      "لتجهيز تطبيق المصادقة، اكتب رمز التفعيل الذي وصلك عند تعيين حسابك مشرفًا. ينتهي بعد 24 ساعة ويتوقف عند اكتمال الإعداد. إذا انقطع الإعداد، يمكن استخدام الرمز نفسه مرة أخرى حتى ذلك الوقت.",
    enrolmentCodeBootstrap:
      "تنشئ أول مشرف؟ لا تحتاج إلى رمز. ارجع إلى صفحة الإعداد واكتب البيانات نفسها من جديد.",
    enrolmentCodeBootstrapLink: "افتح صفحة الإعداد",
    enrolmentCodeLabel: "رمز التفعيل",
    enrolmentCodeHint: "شكله مثل \u2066abcde-fghjk-mnpqr-stuvw\u2069",
    enrolmentCodeSubmit: "تابع",

    enrolTitle: "جهّز تطبيق المصادقة",
    enrolLead:
      "حسابات المشرفين تحتاج إلى خطوة ثانية عند كل دخول. جهّز تطبيق مصادقة على جوالك الآن.",
    enrolSteps: [
      "نزّل تطبيق مصادقة على جوالك. أي تطبيق يعطي رموز مؤقتة مرتبطة بالوقت يكفي.",
      "في التطبيق، أضف حسابًا واختر إدخال المفتاح يدويًا. اكتب المفتاح الظاهر أدناه، واختر النوع المرتبط بالوقت.",
      "اكتب الرمز المكوّن من 6 أرقام اللي يظهره التطبيق لبريدج نولدج، وبعدين اضغط تأكيد.",
    ],
    keyLabel: "مفتاحك",
    keyNote:
      "أبقِ هذا المفتاح سرًّا. من يملكه يستطيع إنشاء رموزك. يظهر في هذه الصفحة فقط.",
    linkLabel: "على نفس الجوال؟ افتحه في تطبيق المصادقة",
    enrolCodeLabel: "الرمز من التطبيق",
    confirm: "تأكيد",
    loadingKey: "نجهّز مفتاحك…",

    recoveryTitle: "احفظ رموز الاسترداد",
    recoveryLead:
      "إذا ضاع جوالك، كل رمز من هذي الرموز يخليك تدخل مرة وحدة بدل رمز المصادقة. تظهر لك الحين فقط.",
    recoveryWarn:
      "اطبعها أو احفظها في تطبيق لإدارة كلمات المرور. أي أحد عنده رمز وكلمة مرورك يقدر يدخل باسمك.",
    recoveryList: "رموز الاسترداد، وعددها {count}",
    copyAll: "انسخ الكل",
    copied: "تم النسخ.",
    print: "اطبع",
    savedCheck: "حفظت رموز الاسترداد",
    goToSignIn: "اذهب إلى تسجيل الدخول",
    afterEnrol:
      "تم تجهيز المصادقة. انتظر حتى يعرض التطبيق رمزًا جديدًا (الرمز الذي استخدمته للتو لا يعمل مرة أخرى)، ثم سجّل دخولك بكلمة المرور وهذا الرمز.",
    copyFailed: "ما قدرنا ننسخ. حدّد الرموز وانسخها بيدك.",

    bootstrapTitle: "إنشاء أول مشرف",
    bootstrapStepTitle: "أكمل إعداد أول مشرف",
    bootstrapLead:
      "استخدم هذي الصفحة مرة وحدة، عشان تحوّل حساب سجّلته في الموقع إلى أول مشرف. تتوقف عن العمل أول ما يجهّز هذا المشرف تطبيق المصادقة. إذا انقطع الإعداد، اكتب نفس البيانات مرة ثانية خلال 24 ساعة وكمّل.",
    bootstrapEmail: "بريد حسابك",
    bootstrapPassword: "كلمة مرور الحساب",
    bootstrapToken: "رمز الإعداد",
    bootstrapTokenHint: "رمز الإعداد اللي عطاك إياه صاحب الموقع.",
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
      unavailable: "دخول المشرفين غير متاح حاليًا. تواصل مع صاحب الموقع.",
      too_many_passwords:
        "محاولات دخول كثيرة. انتظر من 15 دقيقة إلى ساعة وحاول مرة ثانية.",
      too_many_codes:
        "رموز خاطئة كثيرة. انتظر من 10 دقائق إلى ساعة وحاول مرة ثانية.",
      too_many_attempts: "محاولات كثيرة. انتظر شوي وحاول مرة ثانية.",
      totp_locked:
        "رموز خاطئة كثيرة على هذا الحساب. استخدم رمز استرداد، أو انتظر حتى 24 ساعة.",
      too_many_bootstrap:
        "محاولات كثيرة لإنشاء أول مشرف. انتظر حتى ساعة وحاول مرة أخرى.",
      challenge_expired: "انتهت صلاحية هذا الدخول. ابدأ من جديد.",
      code_invalid: "الرمز غير صحيح. تأكد من التطبيق وحاول مرة ثانية.",
      code_replayed:
        "استُخدم هذا الرمز للتو. انتظر حتى يعرض التطبيق رمزًا جديدًا.",
      enrolment_code_invalid:
        "رمز التفعيل غير صحيح، أو انتهت صلاحيته، أو سبق استخدامه لإكمال الإعداد. اطلب من صاحب الموقع رمزًا جديدًا، أو استخدم صفحة الإعداد إذا كنت تنشئ أول مشرف.",
      already_enrolled: "فيه تطبيق مصادقة مجهّز لهذا الحساب. ادخل برمز منه.",
    } as Partial<Record<string, string>>,
    bootstrapErrors: {
      unauthenticated:
        "البريد الإلكتروني أو كلمة المرور أو رمز الإعداد غير صحيح.",
    } as Partial<Record<string, string>>,
  },
} satisfies Record<Locale, unknown>;

export type AdminAuthCopy = (typeof ADMIN_AUTH_COPY)[Locale];

/** The public sign-in's answer to a correct password for a paused agency account. */
export const PUBLIC_SIGN_IN_REFUSALS = {
  en: {
    agency_paused: {
      text: "Agency accounts are paused for now. Contact support to find out more.",
      linkText: "Contact support",
      href: "/support",
    },
  },
  ar: {
    agency_paused: {
      text: "حسابات الوكالات موقوفة مؤقتًا. تواصل مع الدعم لمعرفة المزيد.",
      linkText: "تواصل مع الدعم",
      href: "/support",
    },
  },
} satisfies Record<
  Locale,
  Record<string, { text: string; linkText: string; href: string }>
>;
