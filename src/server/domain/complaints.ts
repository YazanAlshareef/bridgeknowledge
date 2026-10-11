/**
 * Complaints (D-0039): pure rules, no database. A complaint is classified by
 * plain keyword rules, never by a model, so the same words always give the same
 * result and a reviewer can read why. The rules only decide how fast a person
 * must look; they never decide the outcome.
 */

export const COMPLAINT_CATEGORIES = [
  "service",
  "school",
  "payment",
  "visa",
  "data_privacy",
  "conduct",
  "other",
] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_SEVERITIES = [
  "low",
  "medium",
  "high",
  "urgent",
] as const;
export type ComplaintSeverity = (typeof COMPLAINT_SEVERITIES)[number];

export const COMPLAINT_STATUSES = [
  "new",
  "triaged",
  "in_progress",
  "resolved",
  "closed",
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const COMPLAINT_LIMITS = {
  message: 2000,
  subject: 120,
  note: 1000,
  draft: 1500,
} as const;

const TRANSITIONS: Record<ComplaintStatus, readonly ComplaintStatus[]> = {
  new: ["triaged", "in_progress", "closed"],
  triaged: ["in_progress", "resolved", "closed"],
  in_progress: ["resolved", "closed"],
  resolved: ["closed", "in_progress"],
  closed: [],
};

export function canTransitionComplaint(
  from: ComplaintStatus,
  to: ComplaintStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Words that mean a person must see this at once. English and Arabic. */
const URGENT = [
  "lawyer",
  "legal action",
  "sue$",
  "sued$",
  "suing",
  "attorney",
  "court$",
  "lawsuit",
  "police",
  "threat",
  "harras",
  "abus",
  "assault",
  "unsafe",
  "danger",
  "fraud",
  "scam",
  "stol",
  "steal",
  "theft",
  "robb",
  "blackmail",
  "kill",
  "rape",
  "violence",
  "illegal",
  "legal",
  "ombudsman",
  "regulator",
  "extort",
  "kidnap",
  "weapon",
  "bomb",
  "bribe",
  "leak",
  "breach",
  "hack",
  "hurt myself",
  "hit me",
  "hit my",
  "beat$",
  "beaten",
  "beating",
  "touched me",
  "touching me",
  "inappropriate",
  "confiscat",
  "forced$",
  "took my money",
  "disappeared$",
  "not safe",
  "not feel safe",
  "n't feel safe",
  "dont feel safe",
  "racis",
  "discriminat",
  "i want to die",
  "wish i was dead",
  "suicid",
  "end my life",
  "kill myself",
  "want to die",
  "discriminat",
  "trafficking",
  "suicide",
  "self-harm",
  "self harm",
  "محامي",
  "قانوني",
  "شرطة",
  "تهديد",
  "تحرش",
  "اعتداء",
  "احتيال",
  "نصب",
  "سرقة",
  "خطر",
  "هدد",
  "يهدد",
  "اعتدى",
  "سرق",
  "احتال",
  "نصاب",
  "ابتزاز",
  "ضرب",
  "عنف",
  "دعوى",
  "قضية",
  "انتحار",
  "انتحر",
  "تهدد",
  "قتل",
  "اغتصاب",
  "محكم",
  "محام",
  "خطير",
  "مسروق",
  "ابتز",
  "يبتز",
  "يقتل",
  "اغتصب",
  "تمييز",
  "عنصري",
  "اعتد",
  "تسريب",
  "اختراق",
  "ابلغ الشرطه",
];

const CATEGORY_WORDS: Record<
  Exclude<ComplaintCategory, "other">,
  readonly string[]
> = {
  payment: [
    "refund",
    "charge",
    "payment",
    "pay",
    "paid",
    "money",
    "overcharg",
    "cash",
    "bank",
    "invoice",
    "deposit",
    "fee$",
    "fees$",
    "استرداد",
    "مبلغ",
    "دفع",
    "رسوم",
    "فاتورة",
  ],
  visa: ["visa", "embassy", "تأشيرة", "سفارة"],
  data_privacy: [
    "my data",
    "personal data",
    "privacy",
    "delete my",
    "بياناتي",
    "خصوصية",
  ],
  conduct: [
    "rude",
    "ignored",
    "unprofessional",
    "lied$",
    "misled",
    "وقح",
    "تجاهل",
    "كذب",
    "ضللني",
  ],
  school: [
    "school",
    "college",
    "teacher",
    "course",
    "class$",
    "accommodation",
    "مدرسة",
    "كلية",
    "معهد",
    "دورة",
    "سكن",
  ],
  service: [
    "slow$",
    "no reply",
    "waiting",
    "delay",
    "application",
    "support",
    "بطيء",
    "لا رد",
    "تأخير",
    "طلب",
    "الدعم",
  ],
};

export interface ComplaintTriage {
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  /** Why it was raised, for staff. Never contains the complaint's own words. */
  flags: string[];
  /** A person must be told right away. */
  escalate: boolean;
}

/**
 * Fold the spellings that defeat plain matching: Arabic diacritics and tatweel,
 * Persian yeh/kaf, alef variants, zero-width characters.
 */
function fold(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[\u06CC\u0649]/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u06A9/g, "\u0643")
    .replace(/[\u0623\u0625\u0622]/g, "\u0627");
}

/**
 * A word matches at the START of a word, so "issue" is not "sue" and "منصب" is
 * not "نصب" while "threatened" still matches "threat". A trailing "$" means the
 * whole word ("fee", not "feel").
 */
function matches(text: string, word: string): boolean {
  const whole = word.endsWith("$");
  const stem = fold(whole ? word.slice(0, -1) : word).replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
  // Arabic glues one-letter prefixes (and, with, for, the) onto a word.
  const prefix = /\p{Script=Arabic}/u.test(stem)
    ? "(?:[\\u0648\\u0628\\u0644\\u0641\\u0643\\u0633]{0,2}\\u0627\\u0644|\\u0644\\u0644|[\\u0648\\u0628\\u0644\\u0641\\u0643\\u0633])?"
    : "";
  const tail = whole ? "(?![\\p{L}\\p{N}])" : "";
  return new RegExp(`(?<![\\p{L}\\p{N}])${prefix}${stem}${tail}`, "u").test(
    text,
  );
}

function hits(text: string, words: readonly string[]): number {
  return words.filter((w) => matches(text, w)).length;
}

/**
 * Category = the one with the most keyword hits (first listed wins a tie).
 * Severity: any urgent word is `urgent`; a payment or data matter is `high`;
 * conduct and visa are `medium`; the rest `low`. A refund or compensation is
 * never decided here (the agent has no tool for it).
 */
export function triageComplaint(message: string): ComplaintTriage {
  const text = fold(message);
  const urgent = hits(text, URGENT) > 0;

  let category: ComplaintCategory = "other";
  let best = 0;
  for (const key of Object.keys(
    CATEGORY_WORDS,
  ) as (keyof typeof CATEGORY_WORDS)[]) {
    const n = hits(text, CATEGORY_WORDS[key]);
    if (n > best) {
      best = n;
      category = key;
    }
  }

  const flags: string[] = [];
  if (urgent) flags.push("urgent_words");
  if (category === "payment") flags.push("money");
  if (category === "data_privacy") flags.push("personal_data");

  // "No signal" is not "harmless": text the rules do not recognise is ranked
  // medium, not low, so it is not buried under recognised complaints.
  let severity: ComplaintSeverity = category === "other" ? "medium" : "low";
  if (urgent) severity = "urgent";
  else if (category === "payment" || category === "data_privacy")
    severity = "high";
  else if (category === "conduct" || category === "visa") severity = "medium";

  return {
    category,
    severity,
    flags,
    escalate: severity === "urgent" || severity === "high",
  };
}

/**
 * A draft reply for staff to edit. Deterministic text, no model, no promise of
 * an outcome, no refund. It is never sent: staff copy what they choose into the
 * resolution note, which is what the complainant sees.
 */
export function draftReply(
  triage: ComplaintTriage,
  locale: "en" | "ar",
  policyTitle: string | null,
): string {
  if (locale === "ar") {
    return [
      "شكرًا لتواصلك معنا. استلمنا شكواك وسيراجعها أحد أعضاء فريقنا.",
      // Never say how the complaint was ranked: the customer can see this text.
      "سنعود إليك بعد المراجعة.",
      policyTitle ? `قد يفيدك أيضًا الاطلاع على: ${policyTitle}.` : "",
      "هذه مسودة ولم تُرسل. لا نَعِد بنتيجة قبل مراجعة الحالة.",
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [
    "Thank you for telling us. We have received your complaint and a member of our team will review it.",
    // Never say how the complaint was ranked: the customer can see this text.
    "We will come back to you after the review.",
    policyTitle ? `You may also find this useful: ${policyTitle}.` : "",
    "This is a draft and has not been sent. We do not promise an outcome before the case is reviewed.",
  ]
    .filter(Boolean)
    .join("\n");
}
