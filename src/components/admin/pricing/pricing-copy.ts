import type { Locale } from "@/lib/locale";
import type { PriceProposalStatus } from "@/server/domain/pricing";

/**
 * Words for the price-change screen (D-0047). English is the source; the Arabic
 * has had no native read yet (BLK-013). Neither language implies a price has
 * changed before an administrator has applied it.
 */

interface PricingCopy {
  nav: string;
  title: string;
  lead: string;
  newTitle: string;
  course: string;
  coursePlaceholder: string;
  currentPrice: string;
  newPrice: string;
  newPriceHint: string;
  reason: string;
  reasonHint: string;
  preview: string;
  invalidAmount: string;
  submit: string;
  submitted: string;
  failed: string;
  listTitle: string;
  filter: string;
  all: string;
  none: string;
  noCourses: string;
  status: Record<PriceProposalStatus, string>;
  change: string;
  large: string;
  largeBadge: string;
  from: string;
  to: string;
  proposedOn: string;
  note: string;
  noteHint: string;
  approve: string;
  reject: string;
  apply: string;
  withdraw: string;
  applyNote: string;
  staleNote: string;
  done: Record<"approve" | "reject" | "apply" | "withdraw", string>;
  actionFailed: string;
}

const en: PricingCopy = {
  nav: "Price changes",
  title: "Price changes",
  lead: "A price changes only in three steps: someone proposes it, an administrator approves it, and an administrator applies it. Applying changes one course's price, and only if that price is still what it was when proposed. Agents and imports cannot change a price.",
  newTitle: "Propose a price change",
  course: "Course",
  coursePlaceholder: "Choose a course",
  currentPrice: "Current price",
  newPrice: "New price",
  newPriceHint: "In the course's own currency, for example 1250.50",
  reason: "Reason",
  reasonHint: "At least 10 characters. Say where the new price comes from.",
  preview: "This will be proposed as",
  invalidAmount:
    "Enter an exact amount in this currency's units, more than zero.",
  submit: "Propose change",
  submitted: "Proposed. The price has not changed yet.",
  failed: "That did not work and nothing changed.",
  listTitle: "Proposals",
  filter: "Filter by status",
  all: "All",
  none: "No proposals.",
  noCourses: "There are no courses to propose a change for.",
  status: {
    proposed: "Proposed",
    approved: "Approved, not applied",
    rejected: "Rejected",
    applied: "Applied",
    withdrawn: "Withdrawn",
    stale: "Stale: the price changed first",
  },
  change: "Change",
  large: "Large change: a written note is needed to approve it",
  largeBadge: "Large change",
  from: "From",
  to: "To",
  proposedOn: "Proposed",
  note: "Decision note",
  noteHint: "Required to approve a large change.",
  approve: "Approve",
  reject: "Reject",
  apply: "Apply to the course",
  withdraw: "Withdraw",
  applyNote:
    "Applying changes the live price of this one course, if it is still the current price.",
  staleNote:
    "The course's price changed after this was proposed, so nothing was applied. Propose again.",
  done: {
    approve: "Approved. The price has not changed yet.",
    reject: "Rejected.",
    apply: "Applied. The course now has the new price.",
    withdraw: "Withdrawn.",
  },
  actionFailed: "That did not work and nothing changed.",
};

const ar: PricingCopy = {
  nav: "تغييرات الأسعار",
  title: "تغييرات الأسعار",
  lead: "لا يتغير السعر إلا بثلاث خطوات: يقترحه شخص، ثم يوافق عليه مسؤول، ثم يطبّقه مسؤول. التطبيق يغيّر سعر دورة واحدة فقط، وفقط إذا كان السعر ما زال كما كان وقت الاقتراح. لا يستطيع الوكلاء ولا الاستيراد تغيير سعر.",
  newTitle: "اقتراح تغيير سعر",
  course: "الدورة",
  coursePlaceholder: "اختر دورة",
  currentPrice: "السعر الحالي",
  newPrice: "السعر الجديد",
  newPriceHint: "بعملة الدورة نفسها، مثل 1250.50",
  reason: "السبب",
  reasonHint: "10 أحرف على الأقل. اذكر مصدر السعر الجديد.",
  preview: "سيُقترح على أنه",
  invalidAmount: "أدخل مبلغًا دقيقًا بوحدات هذه العملة، أكبر من صفر.",
  submit: "اقتراح التغيير",
  submitted: "تم الاقتراح. السعر لم يتغير بعد.",
  failed: "لم ينجح ذلك ولم يتغير شيء.",
  listTitle: "الاقتراحات",
  filter: "تصفية حسب الحالة",
  all: "الكل",
  none: "لا توجد اقتراحات.",
  noCourses: "لا توجد دورات لاقتراح تغيير عليها.",
  status: {
    proposed: "مقترَح",
    approved: "موافَق عليه ولم يُطبَّق",
    rejected: "مرفوض",
    applied: "مُطبَّق",
    withdrawn: "مسحوب",
    stale: "قديم: تغيّر السعر قبله",
  },
  change: "التغيير",
  large: "تغيير كبير: يلزم ملاحظة مكتوبة للموافقة عليه",
  largeBadge: "تغيير كبير",
  from: "من",
  to: "إلى",
  proposedOn: "اقتُرح في",
  note: "ملاحظة القرار",
  noteHint: "مطلوبة للموافقة على تغيير كبير.",
  approve: "موافقة",
  reject: "رفض",
  apply: "تطبيق على الدورة",
  withdraw: "سحب",
  applyNote:
    "التطبيق يغيّر السعر الحي لهذه الدورة وحدها، إذا كان ما زال السعر الحالي.",
  staleNote:
    "تغيّر سعر الدورة بعد اقتراح هذا التغيير، فلم يُطبَّق شيء. اقترح من جديد.",
  done: {
    approve: "تمت الموافقة. السعر لم يتغير بعد.",
    reject: "تم الرفض.",
    apply: "تم التطبيق. للدورة الآن السعر الجديد.",
    withdraw: "تم السحب.",
  },
  actionFailed: "لم ينجح ذلك ولم يتغير شيء.",
};

export const PRICING_COPY: Record<Locale, PricingCopy> = { en, ar };
