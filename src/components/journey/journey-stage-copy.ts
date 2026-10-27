import type { Locale } from "@/lib/locale";
import type { JourneyStage } from "@/server/domain/enums";

/**
 * The nine stages of an application, in words: ONE source, read by the
 * homepage's journey band (`home/HowItWorks.tsx`) and by the `/how-it-works`
 * page. Before W7 the homepage held the only copy; a second page that wanted
 * the same stages would have carried a second set of words to keep in step.
 *
 * Keyed by the real `JourneyStage` union, so a stage added to the domain
 * without words here fails `pnpm typecheck`. The wording is checked against
 * `docs/SECURITY.md`: the platform guides and records, it never grants,
 * approves or secures anything. Arabic is in the Gulf register, with no em
 * dashes.
 */
export interface JourneyStageCopy {
  label: string;
  detail: string;
}

export const JOURNEY_STAGE_COPY = {
  en: {
    discovery: {
      label: "Find a school",
      detail: "Compare schools, courses and prices in one place.",
    },
    application: {
      label: "Apply",
      detail: "One application, sent straight to the school's own dashboard.",
    },
    acceptance: {
      label: "Offer",
      detail: "Track the school's decision and what it asks for next.",
    },
    visa: {
      label: "Visa",
      detail: "Guidance on the documents your appointment will need.",
    },
    accommodation: {
      label: "Accommodation",
      detail: "Choose from the housing the school itself offers.",
    },
    flight: {
      label: "Flights",
      detail: "Record your travel so arrival details line up.",
    },
    pre_departure: {
      label: "Before you fly",
      detail: "A checklist of what to carry and what to expect.",
    },
    arrival: {
      label: "Arrival",
      detail: "Confirm you've arrived, with a note for anything to remember.",
    },
    study: {
      label: "Study",
      detail: "Your course, your accommodation, your dates, in one place.",
    },
  },
  ar: {
    discovery: {
      label: "ابحث عن معهد",
      detail: "قارن بين المعاهد والدورات والأسعار في مكان واحد.",
    },
    application: {
      label: "قدّم طلبك",
      detail: "طلب واحد يوصل مباشرة للوحة المعهد.",
    },
    acceptance: {
      label: "عرض القبول",
      detail: "تابع قرار المعهد والخطوة اللي يطلبها منك بعده.",
    },
    visa: {
      label: "التأشيرة",
      detail: "إرشادات عن المستندات اللي يحتاجها موعد التأشيرة.",
    },
    accommodation: {
      label: "السكن",
      detail: "اختر من خيارات السكن اللي يوفرها المعهد نفسه.",
    },
    flight: {
      label: "الرحلة الجوية",
      detail: "سجّل تفاصيل سفرك عشان تتوافق مع موعد وصولك.",
    },
    pre_departure: {
      label: "قبل السفر",
      detail: "قائمة بكل شي تحتاج تجهزه وتتأكد منه قبل ما تسافر.",
    },
    arrival: {
      label: "الوصول",
      detail: "أكّد وصولك، واكتب ملاحظة لأي شي تبي تتذكره.",
    },
    study: {
      label: "الدراسة",
      detail: "دورتك وسكنك ومواعيدك، كلها في مكان واحد.",
    },
  },
} satisfies Record<Locale, Record<JourneyStage, JourneyStageCopy>>;
