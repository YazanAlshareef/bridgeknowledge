import type { Locale } from "@/lib/locale";

import type { LengthChoice } from "./finder-url";

/**
 * The guided finder's words, in both product locales.
 *
 * Its own file (not part of `home-copy.ts`) because the finder is the one
 * client component on the homepage: importing the whole homepage copy into it
 * would ship the FAQ and every section's text to the browser for nothing.
 *
 * The same rules as `home-copy.ts` apply: nothing here may claim more than the
 * finder does (it builds a search link, it does not recommend or rank), and
 * the Arabic is written for Gulf readers, with no em dashes.
 */
export interface FinderCopy {
  title: string;
  lead: string;
  /** Shown instead of the questions when JavaScript is off. */
  noScript: string;
  progress: (step: number, total: number) => string;
  /** The four step names, in order: goal, destination, budget, length. */
  stepLabels: [string, string, string, string];
  goalQuestion: string;
  destinationQuestion: string;
  /** "Not sure yet": the choice that leaves that filter off. */
  notSure: string;
  budgetQuestion: string;
  budgetHint: string;
  currencyLabel: string;
  budgetAmountLabel: string;
  budgetError: string;
  lengthQuestion: string;
  lengths: Record<LengthChoice, string>;
  next: string;
  back: string;
  finish: string;
}

export const FINDER_COPY = {
  en: {
    title: "Get your best-fit options in 30 seconds",
    lead: "Four short questions. Your answers become filters on the school search. Nothing is saved, and you don't need an account.",
    noScript:
      "The guided questions need JavaScript. You can still use the search above, or browse every school.",
    progress: (step, total) => `Question ${step} of ${total}`,
    stepLabels: ["Goal", "Country", "Budget", "Length"],
    goalQuestion: "What do you want to study?",
    destinationQuestion: "Where would you like to study?",
    notSure: "Not sure yet",
    budgetQuestion: "What is your budget per week?",
    budgetHint:
      "The most you would pay for a week of study, in the currency the school charges in. You can skip this.",
    currencyLabel: "Currency",
    budgetAmountLabel: "Most per week",
    budgetError: "Enter a whole number, like 300, or leave it empty.",
    lengthQuestion: "How long do you want to study?",
    lengths: {
      any: "Any length",
      short: "Up to 4 weeks",
      medium: "5 to 12 weeks",
      long: "13 weeks or more",
    },
    next: "Next",
    back: "Back",
    finish: "Show my schools",
  },
  ar: {
    title: "خيارات تناسبك في 30 ثانية",
    lead: "أربعة أسئلة سريعة، وإجاباتك تتحول لفلاتر في البحث عن المعاهد. ما ينحفظ منها شي، وما تحتاج حساب.",
    noScript:
      "الأسئلة تحتاج جافاسكربت. تقدر تستخدم البحث فوق، أو تتصفح كل المعاهد.",
    progress: (step, total) => `السؤال ${step} من ${total}`,
    stepLabels: ["الهدف", "الدولة", "الميزانية", "المدة"],
    goalQuestion: "وش تبي تدرس؟",
    destinationQuestion: "وين تبي تدرس؟",
    notSure: "للحين ما قررت",
    budgetQuestion: "كم ميزانيتك للأسبوع؟",
    budgetHint:
      "أعلى مبلغ تبي تدفعه لأسبوع دراسة، بالعملة اللي يتعامل فيها المعهد. تقدر تتخطى هالسؤال.",
    currencyLabel: "العملة",
    budgetAmountLabel: "أعلى مبلغ في الأسبوع",
    budgetError: "اكتب رقم صحيح، مثل 300، أو خلّه فاضي.",
    lengthQuestion: "كم مدة الدراسة اللي تبيها؟",
    lengths: {
      any: "أي مدة",
      short: "حتى 4 أسابيع",
      medium: "من 5 إلى 12 أسبوعًا",
      long: "13 أسبوعًا أو أكثر",
    },
    next: "التالي",
    back: "رجوع",
    finish: "اعرض المعاهد المناسبة",
  },
} satisfies Record<Locale, FinderCopy>;
