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
 * finder does (it builds a search link, it does not recommend, rank or match),
 * and the Arabic is written for Gulf readers, with no em dashes.
 */
export interface FinderCopy {
  /** Counted from the questions actually asked, never a typed "four". */
  title: (questions: number) => string;
  lead: string;
  progress: (step: number, total: number) => string;
  /** The step names, in order: goal, destination, budget, length. */
  stepLabels: [string, string, string, string];
  goalQuestion: string;
  destinationQuestion: string;
  /** "Not sure yet": the choice that leaves that filter off. */
  notSure: string;
  budgetQuestion: string;
  budgetHint: string;
  currencyLabel: string;
  currencyPlaceholder: string;
  currencyRequired: string;
  budgetAmountLabel: string;
  budgetError: string;
  lengthQuestion: string;
  lengths: Record<LengthChoice, string>;
  next: string;
  back: string;
  finish: string;
}

const EN_COUNT = ["zero", "one", "two", "three", "four", "five", "six"];

/** "بسؤال واحد", "بسؤالين", "بثلاثة أسئلة", "بأربعة أسئلة". */
function arQuestions(n: number): string {
  if (n === 1) return "بسؤال واحد";
  if (n === 2) return "بسؤالين";
  const words: Record<number, string> = { 3: "ثلاثة", 4: "أربعة" };
  return `ب${words[n] ?? n} أسئلة`;
}

export const FINDER_COPY = {
  en: {
    title: (questions) =>
      `Narrow the list in ${EN_COUNT[questions] ?? questions} ${questions === 1 ? "question" : "questions"}`,
    lead: "Answer what you know and skip the rest. Your answers become filters on the school search. Nothing is saved, and you don't need an account.",
    progress: (step, total) => `Question ${step} of ${total}`,
    stepLabels: ["Goal", "Destination", "Budget", "Length"],
    goalQuestion: "What do you want to study?",
    destinationQuestion: "Where would you like to study?",
    notSure: "Not sure yet",
    budgetQuestion: "What is your budget per week?",
    budgetHint:
      "The most you would pay for a week of study, in the currency the school charges in. You can skip this.",
    currencyLabel: "Currency",
    currencyPlaceholder: "Choose a currency",
    currencyRequired: "Choose the currency this amount is in.",
    budgetAmountLabel: "Most you'd pay per week",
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
    title: (questions) => `ضيّق القائمة ${arQuestions(questions)}`,
    lead: "جاوب على اللي تعرفه وتخطَّ الباقي. إجاباتك تتحول لفلاتر في البحث عن المعاهد. ما ينحفظ منها شي، وما تحتاج حساب.",
    progress: (step, total) => `السؤال ${step} من ${total}`,
    stepLabels: ["الهدف", "الوجهة", "الميزانية", "المدة"],
    goalQuestion: "وش تبي تدرس؟",
    destinationQuestion: "وين تبي تدرس؟",
    notSure: "للحين ما قررت",
    budgetQuestion: "كم ميزانيتك للأسبوع؟",
    budgetHint:
      "أعلى مبلغ تبي تدفعه لأسبوع دراسة، بالعملة اللي يتعامل فيها المعهد. تقدر تتخطى هالسؤال.",
    currencyLabel: "العملة",
    currencyPlaceholder: "اختر العملة",
    currencyRequired: "اختر العملة اللي يتعامل فيها هالمبلغ.",
    budgetAmountLabel: "أعلى مبلغ تدفعه في الأسبوع",
    budgetError: "اكتب رقمًا بدون كسور، مثل 300، أو اتركه فارغًا.",
    lengthQuestion: "كم مدة الدراسة اللي تبيها؟",
    lengths: {
      any: "أي مدة",
      short: "حتى 4 أسابيع",
      medium: "من 5 إلى 12 أسبوعًا",
      long: "13 أسبوعًا أو أكثر",
    },
    next: "التالي",
    back: "رجوع",
    finish: "اعرض المعاهد",
  },
} satisfies Record<Locale, FinderCopy>;
