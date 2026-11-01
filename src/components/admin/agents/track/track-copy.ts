import type { Locale } from "@/lib/locale";
import type { AgentDepartment } from "@/server/domain/agent-org";
import type { TrackState } from "@/server/domain/agent-track";

/**
 * Words for the Agent Race Track (D-0063). The Arabic is written in the house
 * style and is awaiting a native read (docs/TASKS.md). Digits are Latin.
 */
export interface TrackCopy {
  title: string;
  lead: string;
  view: { label: string; track: string; list: string };
  demo: {
    label: string;
    on: string;
    off: string;
    hint: string;
    banner: string;
  };
  summary: {
    off: string;
    noneReported: string;
    counts: (total: number, parts: string) => string;
    part: (n: number, label: string) => string;
    join: string;
  };
  state: Record<TrackState, string>;
  stateHint: Record<TrackState, string>;
  marks: { garage: string; start: string; pit: string; finish: string };
  department: Record<AgentDepartment, string>;
  noDepartment: string;
  panel: {
    empty: string;
    heading: string;
    department: string;
    state: string;
    task: string;
    noTask: string;
    lastActivity: string;
    never: string;
    open: string;
    close: string;
  };
  carLabel: (name: string, state: string) => string;
  trackLabel: string;
  listLabel: string;
  announce: (name: string, state: string) => string;
}

const en: TrackCopy = {
  title: "Agent race track",
  lead: "One car for each agent. A car moves only when the agent really does: nothing here is made up.",
  view: { label: "View", track: "Track", list: "List" },
  demo: {
    label: "Demo",
    on: "On",
    off: "Off",
    hint: "Shows sample cars so you can see the idea.",
    banner:
      "Demo: not real activity. These cars are samples. Nothing is saved, no agent is doing anything, and the real state is hidden while this is on.",
  },
  summary: {
    off: "Agents are off. Nothing is running.",
    noneReported: "No agent has reported yet. Nothing is running.",
    counts: (total, parts) => `${total} agents: ${parts}.`,
    part: (n, label) => `${n} ${label}`,
    join: ", ",
  },
  state: {
    garage: "In the garage",
    start: "At the start line",
    driving: "Driving",
    pit: "In the pit",
    red_flag: "Red flag",
    broken: "Broken down",
    finish: "Finish flag",
  },
  stateHint: {
    garage: "Not switched on, so it is not working.",
    start: "Connected and ready. Nothing is running.",
    driving: "A task is running now.",
    pit: "Waiting for a person to decide.",
    red_flag: "Paused by an administrator.",
    broken: "Its last run failed.",
    finish: "Finished a run a moment ago.",
  },
  marks: {
    garage: "Garage",
    start: "Start",
    pit: "Pit",
    finish: "Finish",
  },
  department: {
    ceo: "Executive",
    marketing: "Marketing",
    sales: "Sales",
    rnd: "Research and development",
    finance: "Finance",
    operations: "Operations",
    engineering: "Engineering",
  },
  noDepartment: "Not placed yet",
  panel: {
    empty: "Choose a car to see its agent.",
    heading: "Agent",
    department: "Department",
    state: "State",
    task: "Current task",
    noTask: "Nothing running.",
    lastActivity: "Last activity",
    never: "None yet",
    open: "Open this agent",
    close: "Close",
  },
  carLabel: (name, state) => `${name}: ${state}. Press Enter for details.`,
  trackLabel: "Agent race track",
  listLabel: "Agents and their state",
  announce: (name, state) => `${name}: ${state}.`,
};

const ar: TrackCopy = {
  title: "مضمار الوكلاء",
  lead: "سيارة لكل وكيل. لا تتحرك السيارة إلا إذا تحرك الوكيل نفسه، ولا يوجد هنا شيء مختلق.",
  view: { label: "العرض", track: "المضمار", list: "القائمة" },
  demo: {
    label: "تجريبي",
    on: "شغّال",
    off: "متوقف",
    hint: "يعرض سيارات نموذجية عشان تشوف الفكرة.",
    banner:
      "تجريبي: هذا ليس نشاط وكيل حقيقي. السيارات هنا نماذج. لا يُحفظ شيء، ولا يعمل أي وكيل، والحالة الحقيقية مخفية ما دام هذا الوضع يعمل.",
  },
  summary: {
    off: "الوكلاء متوقفون. ما في شي يشتغل.",
    noneReported: "لم يبلغ أي وكيل حتى الآن. لا شيء يعمل.",
    counts: (total, parts) => `عدد الوكلاء: ${total}. ${parts}.`,
    part: (n, label) => `${label}: ${n}`,
    join: "، ",
  },
  state: {
    garage: "في الكراج",
    start: "عند خط البداية",
    driving: "يسير",
    pit: "في منطقة الصيانة",
    red_flag: "علم أحمر",
    broken: "معطّل",
    finish: "علم النهاية",
  },
  stateHint: {
    garage: "غير مفعّل، فما يشتغل.",
    start: "متصل وجاهز. ما في شي يشتغل.",
    driving: "مهمة تعمل الآن.",
    pit: "ينتظر قرار شخص.",
    red_flag: "أوقفه مسؤول.",
    broken: "آخر تشغيل له فشل.",
    finish: "أنهى تشغيل مهمة قبل لحظات.",
  },
  marks: {
    garage: "الكراج",
    start: "البداية",
    pit: "الصيانة",
    finish: "النهاية",
  },
  department: {
    ceo: "الإدارة التنفيذية",
    marketing: "التسويق",
    sales: "المبيعات",
    rnd: "البحث والتطوير",
    finance: "المالية",
    operations: "العمليات",
    engineering: "الهندسة",
  },
  noDepartment: "غير موزّع بعد",
  panel: {
    empty: "اختر سيارة عشان تشوف وكيلها.",
    heading: "الوكيل",
    department: "القسم",
    state: "الحالة",
    task: "المهمة الحالية",
    noTask: "ما في شي يشتغل.",
    lastActivity: "آخر نشاط",
    never: "لا يوجد بعد",
    open: "افتح هذا الوكيل",
    close: "إغلاق",
  },
  carLabel: (name, state) => `${name}: ${state}. اضغط ⁦Enter⁩ للتفاصيل.`,
  trackLabel: "مضمار الوكلاء",
  listLabel: "الوكلاء وحالتهم",
  announce: (name, state) => `${name}: ${state}.`,
};

export const TRACK_COPY: Record<Locale, TrackCopy> = { en, ar };
