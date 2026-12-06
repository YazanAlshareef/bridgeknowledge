import type { Locale } from "@/lib/locale";
import type { WatchLevel, WatchReasonCode } from "@/server/domain/agent-watch";

/**
 * Words for the agent watch panel (D-0074). The Arabic has NOT been read by a
 * native speaker yet; it is on the native-read list with the rest of the
 * Control Room copy.
 */
export interface AgentWatchCopy {
  heading: string;
  levels: Record<WatchLevel, { title: string; body: string }>;
  reasons: Record<WatchReasonCode, (count: number) => string>;
  lastTick: (at: string) => string;
  noTick: string;
  runtimeLink: string;
  monitorHint: string;
}

const en: AgentWatchCopy = {
  heading: "Is everything running?",
  levels: {
    ok: {
      title: "All running",
      body: "The worker is picking up work on time and nothing needs a person.",
    },
    attention: {
      title: "Running, but needs attention",
      body: "Work is being processed. Something below needs a person.",
    },
    down: {
      title: "Stopped",
      body: "The agents are switched on, but nothing is processing their work. Queued work waits; nothing is lost.",
    },
    off: {
      title: "Switched off",
      body: "The agents are switched off for this deployment, so none of them runs. The list below is what would still stop them once switched on.",
    },
  },
  reasons: {
    agents_off: () =>
      "Agents are switched off (AI_AGENTS_ENABLED is not true in this deployment).",
    worker_never_run: () =>
      "The worker has never run. No scheduler is calling it.",
    worker_stopped: () =>
      "The worker has not run for over 2 hours. The scheduler has stopped or is not calling often enough.",
    worker_delayed: () =>
      "The worker last ran 15 minutes to 2 hours ago. The scheduler is late.",
    paused: () => "The runtime is paused by an administrator.",
    jobs_stuck: (n) =>
      n === 1
        ? "1 job stopped mid-run (its worker died). It will be retried."
        : `${n} jobs stopped mid-run (their worker died). They will be retried.`,
    backlog: () => "Queued work has waited more than 30 minutes.",
    schedules_overdue: (n) =>
      n === 1
        ? "1 schedule is more than 15 minutes overdue."
        : `${n} schedules are more than 15 minutes overdue.`,
    model_missing: () =>
      "No AI model is configured, so agents that need one cannot work.",
    high_findings: (n) =>
      n === 1
        ? "1 high-severity finding is open."
        : `${n} high-severity findings are open.`,
  },
  lastTick: (at) => `Worker last ran ${at}.`,
  noTick: "The worker has never run.",
  runtimeLink: "Open the runtime page",
  monitorHint:
    "An uptime monitor can watch /api/v1/agents/watch: it answers 503 only when the agents are on and stopped.",
};

const ar: AgentWatchCopy = {
  heading: "هل كل شيء يعمل؟",
  levels: {
    ok: {
      title: "كل شيء يعمل",
      body: "العامل يلتقط المهام في وقتها، ولا شيء يحتاج إلى شخص.",
    },
    attention: {
      title: "يعمل، لكن يحتاج انتباهك",
      body: "المهام تُعالَج. أمر في القائمة أدناه يحتاج إلى شخص.",
    },
    down: {
      title: "متوقف",
      body: "الوكلاء مفعَّلون، لكن لا شيء يعالج مهامهم. المهام المنتظرة باقية ولا يضيع شيء.",
    },
    off: {
      title: "مطفأ",
      body: "الوكلاء مطفؤون في بيئة النشر هذه، فلا يعمل أي منهم. القائمة أدناه هي ما سيوقفهم بعد تفعيلهم.",
    },
  },
  reasons: {
    agents_off: () =>
      "الوكلاء مطفؤون (⁦AI_AGENTS_ENABLED⁩ ليست ⁦true⁩ في بيئة النشر هذه).",
    worker_never_run: () => "لم يعمل العامل قط. لا يوجد مُجدوِل يستدعيه.",
    worker_stopped: () =>
      "لم يعمل العامل منذ أكثر من ساعتين. المُجدوِل متوقف أو لا يستدعيه بما يكفي.",
    worker_delayed: () =>
      "آخر تشغيل للعامل كان قبل 15 دقيقة إلى ساعتين. المُجدوِل متأخر.",
    paused: () => "أوقف أحد المسؤولين التشغيل مؤقتًا.",
    jobs_stuck: (n) =>
      `مهام توقفت أثناء التشغيل (توقف عاملها): ${n}. ستُعاد المحاولة.`,
    backlog: () => "مهام منتظرة تجاوز انتظارها 30 دقيقة.",
    schedules_overdue: (n) => `جداول متأخرة أكثر من 15 دقيقة: ${n}.`,
    model_missing: () =>
      "لم يُضبط نموذج ذكاء اصطناعي، فلا يستطيع الوكلاء الذين يحتاجونه العمل.",
    high_findings: (n) => `ملاحظات عالية الخطورة مفتوحة: ${n}.`,
  },
  lastTick: (at) => `آخر تشغيل للعامل: ${at}.`,
  noTick: "لم يعمل العامل قط.",
  runtimeLink: "افتح صفحة التشغيل",
  monitorHint:
    "يمكن لأداة مراقبة أن تراقب ⁦/api/v1/agents/watch⁩: تجيب بـ ⁦503⁩ فقط عندما يكون الوكلاء مفعَّلين ومتوقفين.",
};

export const AGENT_WATCH_COPY: Record<Locale, AgentWatchCopy> = { en, ar };
