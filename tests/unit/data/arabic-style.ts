/**
 * The machine-readable half of `docs/ARABIC_STYLE.md`: the words the Arabic
 * copy must not use, and the Latin text allowed to stay inside Arabic copy.
 *
 * This is a PROPOSAL, not an approved list. No native Saudi reader has signed
 * it off (docs/TASKS.md, "native Saudi reader sign-off"). It exists so that a
 * decision made once in the style guide is checked on every commit instead of
 * remembered. Each entry names what to write instead; the guide explains why.
 *
 * `arabic-style.test.ts` renders these into the guide and fails if the guide
 * and this file disagree, so the page an owner reads is the list that runs.
 */

export type BannedKind =
  | "levantine-egyptian"
  | "hijazi"
  | "najdi-gulf"
  | "foreign-odd"
  | "colloquial"
  | "gendered"
  | "term-collision"
  | "raw-count"
  | "spelling"
  | "punctuation";

export type BannedEntry = {
  id: string;
  kind: BannedKind;
  /**
   * Whole words (a leading و ف ب ل ك and the article ال may attach) and the
   * form to write instead. Letters are compared with diacritics removed and
   * أ إ آ read as ا, so write them plainly.
   */
  words?: Record<string, string>;
  /**
   * Whole words matched with NO clitic prefix. For short words where a prefix
   * would catch a real word (`بس` inside `لبس`).
   */
  bare?: Record<string, string>;
  /** Regular-expression sources over normalised text, for phrases and shapes. */
  patterns?: { source: string; shown: string; instead: string }[];
  /** Like `pattern`, but over the text as written (diacritics, punctuation kept). */
  rawPatterns?: { source: string; shown: string; instead: string }[];
  /** Diacritic-sensitive literals, for a word that is only wrong with its marks. */
  exact?: Record<string, string>;
  why: string;
};

export const BANNED: readonly BannedEntry[] = [
  {
    id: "levantine-egyptian",
    kind: "levantine-egyptian",
    why: "Levantine or Egyptian, not Saudi. The audit named ولسه.",
    words: {
      لسه: "بعد / حتى الآن",
      ولسه: "ولم ... بعد",
      دلوقتي: "الآن",
      ازاي: "كيف",
      كده: "هكذا",
      عايز: "يريد",
      عاوز: "يريد",
      هلق: "الآن",
      بدي: "أريد",
      بدك: "تريد",
      كتير: "كثير",
      هيك: "هكذا",
      منيح: "جيد",
      بلاش: "بلا / دون",
      علشان: "لأن / حتى",
      ايوه: "نعم",
      برضو: "أيضًا",
      برضه: "أيضًا",
      فين: "أين",
      ايه: "نعم (أو ماذا)",
    },
    bare: { ده: "هذا", دول: "هؤلاء", شو: "ماذا", مش: "ليس / غير" },
  },
  {
    id: "hijazi-only",
    kind: "hijazi",
    why: "Hijazi-only. Never in the same sentence as a Najdi word (see the mixing rule).",
    words: { ايش: "ماذا", ليه: "لماذا", دحين: "الآن", كدا: "هكذا" },
  },
  {
    id: "najdi-gulf-only",
    kind: "najdi-gulf",
    why: "Najdi or Gulf only. A reader in Jeddah, Abha or Cairo may stop on it.",
    words: {
      ليش: "لماذا",
      وين: "أين",
      تبي: "تريد",
      يبي: "يريد",
      ابي: "أريد",
      نبي: "نريد",
      تبون: "تريدون",
      للحين: "بعد / حتى الآن",
      الحين: "الآن",
      شوي: "قليلًا / بعد قليل",
      بعدين: "لاحقًا",
      هذي: "هذه",
      الجاية: "التالية",
      الجاي: "التالي",
      جاية: "التالية",
      فاضي: "فارغ",
      فاضية: "فارغة",
      لحالها: "بمفردها",
      لحاله: "بمفرده",
      قدامك: "أمامك",
      راح: "سـ",
      حقه: "الخاص به",
      حقها: "الخاص بها",
      عندك: "لديك",
      عنده: "لديه",
      عندها: "لديها",
      عندنا: "لدينا",
    },
    bare: { وش: "ماذا", لين: "حتى", مو: "ليس / غير" },
    patterns: [
      {
        source: String.raw`(?<![ء-ي])[وفب]?هال(?=[ء-ي]{3})`,
        shown: "هالـ (هالصفحة، بهالشكل)",
        instead: "هذه / بهذا الشكل",
      },
    ],
  },
  {
    id: "dialect-passive",
    kind: "foreign-odd",
    why: "The ان- passive (انحفظ, ينعرض) is spoken Gulf, not written Arabic, and reads as a typo to many Saudi readers. Use the real passive or an active sentence.",
    patterns: [
      {
        source: String.raw`(?<![ء-ي])[وفب]?(?:ان(?:رسل|عرض|حفظ|قبل|رفض|فحص|اكد|طلب|ضاف|عطا|ستخدم|ربط|فتح|قفل)|[ينت]ن(?:حفظ|عرض|ربط|فتح|قفل|قبل|اكد|رسل|رفض|طلب|ضاف|فحص))[ء-ي]*`,
        shown: "انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ...",
        instead: "أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...",
      },
    ],
  },
  {
    id: "foreign-odd",
    kind: "foreign-odd",
    why: "Words a Saudi reader may find foreign or odd. The audit named ولسه, انعطاك and مطفي.",
    words: {
      مطفي: "معطّل / متوقف",
      مطفية: "معطّلة / متوقفة",
      زبط: "نجح / تعذّر",
      زبطت: "نجحت / تعذّرت",
      لقيت: "وجدت",
      لقينا: "وجدنا",
      تلقى: "تجد",
      تلقاهم: "تجدهم",
      بتلقاهم: "ستجدهم",
      ياخذ: "يستغرق / يأخذ",
      تاخذ: "تأخذ",
      يطلع: "يظهر",
      تطلع: "تظهر",
      يشيل: "يزيل",
      تشيل: "تزيل",
      شيل: "أزل",
      شيله: "أزله",
      تشيله: "تزيله",
    },
    exact: {
      موقّف: "موقوف / متوقف",
      يطلّع: "يستخرج",
      دوّر: "ابحث",
      يرجّع: "يعيد",
      نرجّع: "نعيد",
    },
  },
  {
    id: "colloquial-verbs",
    kind: "colloquial",
    why: "Colloquial verbs. The white Saudi voice writes the standard verb; the meaning is the same and every region reads it.",
    words: {
      يسوي: "يفعل",
      تسوي: "تفعل",
      نسوي: "نفعل",
      نسويه: "نفعله",
      تسويه: "تفعله",
      يشتغل: "يعمل",
      تشتغل: "تعمل",
      نشتغل: "نعمل",
      شغال: "يعمل",
      شغالا: "يعمل",
      شغالة: "تعمل",
      شغل: "عمل",
      الشغل: "العمل",
      شوف: "انظر / اعرض",
      تشوف: "ترى / تعرض",
      يشوف: "يرى",
      نشوف: "نرى",
      بيشوف: "سيرى",
      خله: "اتركه",
      كمل: "أكمل",
      يخلص: "ينتهي",
      تخلص: "تنتهي",
      خلص: "انتهى",
      ايميل: "البريد الإلكتروني",
      تخلي: "تجعل",
      تخليه: "تجعله",
      يخليه: "يجعله",
      يخليك: "يجعلك",
      نخليك: "نجعلك",
      بيقبل: "سيقبل",
      بياكد: "سيؤكد",
      بيقدر: "سيستطيع",
      بيسوي: "سيفعل",
      بيعرف: "سيعرف",
      بينفذ: "سينفذ",
      بينفذه: "سينفذه",
      بيظهر: "سيظهر",
      بيطلع: "سيظهر",
      بتظهر: "ستظهر",
      بتدرس: "ستدرس",
      وبيخلص: "وسينتهي",
    },
  },
  {
    id: "colloquial-function-words",
    kind: "colloquial",
    why: "Spoken connectors and fillers. Use the standard word; the sentence stays as short.",
    words: {
      اللي: "الذي / التي / ما",
      عشان: "لـ / حتى / كي",
      ممكن: "يمكن / قد",
      لازم: "يجب",
      شي: "شيء",
      جنب: "بجانب",
      شكله: "صيغته",
    },
    bare: { بس: "فقط" },
    patterns: [
      {
        source: String.raw`(?<![ء-ي])ما\s+فيه(?![ء-ي])|^فيه\s`,
        shown: "ما فيه، فيه (بمعنى يوجد)",
        instead: "لا يوجد / يوجد",
      },
      {
        source: String.raw`(?<![ء-ي])ما\s+عاد(?![ء-ي])`,
        shown: "ما عاد",
        instead: "لم يعد",
      },
      {
        source: String.raw`جنب\s+بعض`,
        shown: "جنب بعض",
        instead: "جنبًا إلى جنب",
      },
      {
        source: String.raw`صار\s+(?:خلل|خطا)`,
        shown: "صار خلل، صار خطأ",
        instead: "حدث خطأ",
      },
      {
        source: String.raw`(?<!\d\s)(?<![ء-ي])ثاني(?:ه|ة)?(?![ء-ي])`,
        shown: "مرة ثانية، دورات ثانية",
        instead: "مرة أخرى، دورات أخرى",
      },
      {
        source: String.raw`(?:مره|موافقه|موافقة|مرة|موثقة|مقالة)\s+وحد[ةه]`,
        shown: "مرة وحدة، موافقة وحدة",
        instead: "مرة واحدة، موافقة واحدة",
      },
      {
        source: String.raw`(?:انتظر|لاول)\s+كم\s`,
        shown: "انتظر كم دقيقة",
        instead: "انتظر بضع دقائق",
      },
    ],
  },
  {
    id: "colloquial-modals",
    kind: "colloquial",
    why: "Spoken 'can'. Use يمكنك / يمكن (or the plain verb).",
    words: {
      تقدر: "يمكنك",
      يقدر: "يمكنه",
      نقدر: "نستطيع",
      تقدرون: "يمكنكم",
      قدرنا: "استطعنا / تمكنّا",
    },
  },
  {
    id: "gendered",
    kind: "gendered",
    why: "A participle that names the reader's gender. Use a noun or a verb (see 'You' in the guide).",
    words: {
      متاكد: "هل تريد المتابعة؟ / تأكيد",
      مسافر: "السفر من",
    },
    patterns: [
      {
        source: String.raw`(?<![ء-ي])جاهز\s+تبدا|مسجل\s+الدخول`,
        shown: "جاهز تبدأ؟، مسجّل الدخول",
        instead: "ابدأ الآن، تم تسجيل دخولك",
      },
    ],
  },
  {
    id: "term-collision",
    kind: "term-collision",
    why: "Terms the glossary reserves. المتقدّم (the applicant) reads as 'advanced' beside the C1 level; the claim is a request to manage a page, not a demand; the enrolled student is not 'منتظم'; 'قدّم' is what the applicant does, not what a school does with an offer; the journey is not a flight.",
    words: {
      منتظم: "ملتحق",
      كمنتظم: "ملتحقًا",
      مطالبة: "طلب إدارة الصفحة",
      مطالبات: "طلبات إدارة الصفحات",
      مطالبتك: "طلبك إدارة الصفحة",
      يطالبون: "يطلبون إدارة الصفحة",
      رحلتك: "مسار طلبك",
    },
    patterns: [
      {
        source: String.raw`(?:قدم|تقديم)\s+قبول|(?<![\u0621-\u064A])[وفبلك]{0,2}المتقدم(?![\u0621-\u064A])`,
        shown: "المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط",
        instead: "مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط",
      },
    ],
  },
  {
    id: "tanween",
    kind: "spelling",
    why: "One spelling of the accusative ending: the mark goes on the letter before the alif (مؤقتًا), as arabicCount() already writes it (أسبوعًا). Not مؤقتاً.",
    rawPatterns: [
      {
        source: String.raw`[\u0621-\u064A]اً`,
        shown: "مؤقتاً، حالياً، تقريباً",
        instead: "مؤقتًا، حاليًا، تقريبًا",
      },
    ],
  },
  {
    id: "punctuation",
    kind: "punctuation",
    why: "Arabic punctuation: ، ؟ ؛ and «». No ASCII comma, question mark or semicolon after Arabic, no curly or straight double quotes, no three dots, no dash standing for a pause or a range.",
    rawPatterns: [
      {
        source: String.raw`[\u0621-\u064A][,;?]|[“”"]|\.\.\.|[—–]`,
        shown: ', ; ? بعد حرف عربي، “ ” " ... — –',
        instead: "، ؛ ؟ «» … ومن X إلى Y",
      },
    ],
  },
  {
    id: "digits",
    kind: "punctuation",
    why: "Western digits 0-9 only, in every string (D-0019).",
    rawPatterns: [
      {
        source: String.raw`[٠-٩۰-۹٫٬]`,
        shown: "٠١٢٣ ٫ ٬",
        instead: "0123 . ,",
      },
    ],
  },
  {
    id: "raw-count",
    kind: "raw-count",
    why: "A number next to a counted noun, written by hand. Arabic nouns change with the number; counts go through arabicCount() in src/lib/arabic-count.ts.",
    patterns: [
      {
        source: String.raw`\{\w*\}\s+(?:اسبوع|اسابيع|اسبوعا|يوم|ايام|يوما|ساعة|ساعات|دقيقة|دقائق|معهد|معاهد|طلب|طلبات|دورة|دورات|رسالة|رسائل|مرة|سنة|سنوات|حرف|احرف|خيار|خيارات|خيارا|وكيل|وكلاء|مسودة|مسودات|موافقات|تنفيذات|تنفيذ|اجراء)(?![ء-ي])`,
        shown: "${n} أسبوع، ${n} معاهد، ${n} موافقات ...",
        instead: "arabicCount(n, ARABIC_NOUNS.week)",
      },
    ],
  },
];

/** A sentence with a marker from each list mixes two regions' speech. */
export const HIJAZI_MARKERS = ["ايش", "ليه", "دحين", "كدا"] as const;
export const NAJDI_MARKERS = [
  "وش",
  "وين",
  "ليش",
  "تبي",
  "يبي",
  "ابي",
  "للحين",
  "لين",
  "مو",
] as const;

// -- Latin inside Arabic ------------------------------------------------------

export type EnglishAllowance = {
  /** Regular-expression source, matched against a Latin run. */
  match: string;
  /** What it is, and why it may stay Latin. */
  reason: string;
  /** If set, allowed only in files whose path starts with one of these. */
  onlyIn?: readonly string[];
};

const ADMIN = [
  "src/components/admin/",
  "src/app/admin/",
  "src/server/domain/ai-agents.ts",
] as const;

/**
 * Latin that may stay inside Arabic copy. Everything else in Arabic copy is an
 * English leftover. The brand is NOT here: it is «بريدج نولدج» in Arabic text.
 * Text inside an explicit bidi isolate (U+2066..U+2069) is also exempt, because
 * it is a deliberate display example (a code format, an email address).
 */
export const ENGLISH_ALLOWED: readonly EnglishAllowance[] = [
  {
    match: "^[ABC][12]$",
    reason: "CEFR level codes (A1 to C2), the same in every language.",
  },
  {
    match: "^(GBP|USD|EUR|AUD|CAD|NZD|SAR|AED|KWD|QAR|BHD|OMR)$",
    reason: "ISO 4217 currency codes the catalogue prices in.",
  },
  {
    match: "^(RUH|JED|DXB|KWI|DMM)$",
    reason: "IATA airport codes in the flight demo.",
  },
  {
    match: "^(BK|ABCD1234)$",
    reason:
      "The shape of an application reference (BK-ABCD1234), shown as an example.",
    onlyIn: ["src/components/admissions/"],
  },
  {
    match: "^(name|example|com)$",
    reason: "The example address name@example.com: an email address is Latin.",
    onlyIn: ["src/components/auth/"],
  },
  {
    match: "^(staff|to|add)$",
    reason:
      "The literal placeholder «staff to add» a draft carries; staff must find that exact text.",
    onlyIn: ["src/components/admissions/"],
  },
  {
    match: "^(CRON|SECRET|WORKER|TICK|URL|BLK)$",
    reason:
      "Environment-variable names and blocker ids, quoted exactly as configured.",
    onlyIn: ADMIN,
  },
  {
    match: "^API$",
    reason: "A technical acronym in an administrator-only note.",
    onlyIn: ADMIN,
  },
];

/**
 * Leaves of an `ar` copy set that hold no Arabic at all on purpose: ids, URL
 * paths, cookie names, and the language switch (which is written in the
 * language it switches to). Any other all-Latin leaf in `ar` is an untranslated
 * string. `path` is a regular expression over the leaf path.
 */
export const LATIN_BY_DESIGN: readonly {
  set: string;
  path: string;
  reason: string;
}[] = [
  {
    set: "LEGAL_COPY",
    path: String.raw`\.id$`,
    reason: "Anchor ids of the legal sections.",
  },
  {
    set: "LEGAL_COPY",
    path: String.raw`\.dl\[\d+\]\.term$`,
    reason: "Cookie names, quoted exactly (bk_session, bk_locale).",
  },
  {
    set: "SITE_COPY",
    path: String.raw`^\.(switchLanguage|switchLanguageAria)$`,
    reason: "The language switch is written in the language it switches to.",
  },
  {
    set: "PUBLIC_SIGN_IN_REFUSALS",
    path: String.raw`\.href$`,
    reason: "A URL path.",
  },
];
