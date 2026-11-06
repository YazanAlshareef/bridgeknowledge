import type { Locale } from "@/lib/locale";
import type {
  BlockerStatus,
  FindingSeverity,
  FindingStatus,
  JobStatus,
  WorkerStatus,
} from "@/server/domain/agent-runtime";

/**
 * Words for the runtime and blocker pages (D-0046). English is the source; the
 * Arabic has not had a native read yet (BLK-013), so it keeps to short plain
 * sentences. Neither language claims more than the data shows.
 */

interface RuntimeCopy {
  nav: { runtime: string; blockers: string };
  runtime: {
    title: string;
    lead: string;
    worker: {
      title: string;
      status: Record<WorkerStatus, string>;
      explain: Record<WorkerStatus, string>;
      lastTick: string;
      none: string;
      scheduler: string;
    };
    controls: {
      title: string;
      runningNow: string;
      pausedNow: string;
      pausedBy: string;
      pause: string;
      resume: string;
      pauseNote: string;
      limits: string;
      failed: string;
      saved: string;
    };
    queue: {
      label: string;
      queued: string;
      running: string;
      succeeded: string;
      failed: string;
      oldest: string;
      expired: string;
      none: string;
      minutes: string;
    };
    model: {
      title: string;
      configured: string;
      notConfigured: string;
      calls: string;
      failed: string;
      tokens: string;
      cost: string;
      notEstimated: string;
      limit: string;
      limitIsDefault: string;
    };
    findings: {
      title: string;
      lead: string;
      none: string;
      severity: Record<FindingSeverity, string>;
      status: Record<FindingStatus, string>;
      seen: string;
      acknowledge: string;
      resolve: string;
      dismiss: string;
      evidence: string;
    };
    schedules: {
      title: string;
      none: string;
      every: string;
      next: string;
      last: string;
      never: string;
      enabled: string;
      disabled: string;
      disable: string;
      enable: string;
      runNow: string;
      queuedNow: string;
    };
    jobs: {
      title: string;
      none: string;
      status: Record<JobStatus, string>;
      attempts: string;
      cancel: string;
      retry: string;
      systemJob: string;
      error: string;
      result: string;
      cancelAsked: string;
    };
    units: { minutes: string; hours: string; days: string };
  };
  blockers: {
    title: string;
    lead: string;
    search: string;
    searchHint: string;
    submit: string;
    all: string;
    openOnly: string;
    none: string;
    count: string;
    missing: string;
    whyNeeded: string;
    canContinue: string;
    proposed: string;
    ownerAction: string;
    blocks: string;
    affected: string;
    updated: string;
    category: Record<string, string>;
    status: Record<BlockerStatus, string>;
    block: Record<string, string>;
    note: string;
    change: string;
    save: string;
    saved: string;
    failed: string;
  };
}

const en: RuntimeCopy = {
  nav: { runtime: "Background work", blockers: "Blockers" },
  runtime: {
    title: "Background work",
    lead: "Whether the agents' queued and scheduled work is really being processed, what is waiting, and what needs a person. Every figure here is read from the database. A worker that has never run is shown as never run.",
    worker: {
      title: "Worker",
      status: {
        never_run: "Never run",
        healthy: "Healthy",
        delayed: "Delayed",
        stopped: "Stopped",
      },
      explain: {
        never_run:
          "No scheduler has ever called the worker. Queued work waits, and nothing runs in the background.",
        healthy:
          "The worker ticked within the last 15 minutes. Queued and scheduled work is being processed.",
        delayed:
          "The last tick was 15 minutes to 2 hours ago. A scheduler may be late or throttled.",
        stopped:
          "The last tick was over 2 hours ago. Work is not being processed continuously. A once-a-day scheduler looks like this for most of the day.",
      },
      lastTick: "Last tick",
      none: "No worker has reported yet.",
      scheduler:
        "Set CRON_SECRET and WORKER_TICK_URL so a scheduler can call the worker (blocker BLK-004).",
    },
    controls: {
      title: "Platform control",
      runningNow: "Accepting work. Jobs start when a worker ticks.",
      pausedNow:
        "Paused. No job starts. Running jobs finish; nothing is killed.",
      pausedBy: "Paused at",
      pause: "Pause all background work",
      resume: "Resume background work",
      pauseNote: "An individual agent can still be paused on its own page.",
      limits: "Limits: {jobs} jobs at once, {agent} per agent.",
      failed: "That did not work and nothing changed.",
      saved: "Saved.",
    },
    queue: {
      label: "Queue",
      queued: "Queued",
      running: "Running",
      succeeded: "Succeeded",
      failed: "Failed",
      oldest: "Oldest due job",
      expired: "Expired leases",
      none: "Nothing is waiting.",
      minutes: "min",
    },
    model: {
      title: "Model use today (UTC)",
      configured: "A model key and name are set.",
      notConfigured:
        "No model is configured. Agents use plain wording (blocker BLK-001).",
      calls: "Answered calls",
      failed: "Failed or refused",
      tokens: "Tokens (in / out)",
      cost: "Estimated cost",
      notEstimated: "Not estimated (no prices set)",
      limit: "Daily token limit",
      limitIsDefault:
        "(built-in default; set GEMINI_DAILY_TOKEN_LIMIT to change it)",
    },
    findings: {
      title: "Findings",
      lead: "What the scheduled checks noticed, with evidence. A finding is a statement, not an action: a person decides what to do.",
      none: "No open findings.",
      severity: {
        info: "Info",
        low: "Low",
        medium: "Medium",
        high: "High",
      },
      status: {
        open: "Open",
        acknowledged: "Acknowledged",
        resolved: "Resolved",
        dismissed: "Dismissed",
      },
      seen: "Seen {n} time(s), last",
      acknowledge: "Acknowledge",
      resolve: "Resolve",
      dismiss: "Dismiss",
      evidence: "Evidence",
    },
    schedules: {
      title: "Scheduled checks",
      none: "No schedule exists yet. They are created the first time the worker runs.",
      every: "Every",
      next: "Next run",
      last: "Last queued",
      never: "Never",
      enabled: "On",
      disabled: "Off",
      disable: "Turn off",
      enable: "Turn on",
      runNow: "Run now",
      queuedNow: "Queued. It runs on the next worker tick.",
    },
    jobs: {
      title: "Recent jobs",
      none: "No job has been queued.",
      status: {
        queued: "Queued",
        running: "Running",
        succeeded: "Succeeded",
        failed: "Failed",
        cancelled: "Cancelled",
      },
      attempts: "Attempt",
      cancel: "Cancel",
      retry: "Retry",
      systemJob: "Platform",
      error: "Error",
      result: "Result",
      cancelAsked: "Cancel requested",
    },
    units: { minutes: "min", hours: "h", days: "d" },
  },
  blockers: {
    title: "Blocker register",
    lead: "What is missing, why it matters, what keeps going meanwhile, and who must act. Placeholders are never presented as real information.",
    search: "Search blockers",
    searchHint: "Key, title, area or missing item",
    submit: "Search",
    all: "All",
    openOnly: "Open only",
    none: "No blocker matches.",
    count: "shown",
    missing: "Missing",
    whyNeeded: "Why it is needed",
    canContinue: "Work that continues",
    proposed: "Proposed resolution",
    ownerAction: "Owner action",
    blocks: "Stops",
    affected: "Affects",
    updated: "Updated",
    category: {
      credential: "Credential",
      integration: "Integration",
      legal: "Legal",
      business: "Business",
      data: "Data",
      infrastructure: "Infrastructure",
      decision: "Decision",
    },
    status: {
      open: "Open",
      workaround_available: "Workaround available",
      waiting_for_owner: "Waiting for owner",
      waiting_for_provider: "Waiting for provider",
      resolved: "Resolved",
      not_applicable: "No longer applicable",
    },
    block: {
      development: "Development",
      testing: "Testing",
      integration: "Integration",
      production: "Production",
    },
    note: "Note (optional)",
    change: "Status",
    save: "Save status",
    saved: "Saved.",
    failed: "That did not work and nothing changed.",
  },
};

const ar: RuntimeCopy = {
  nav: { runtime: "العمل في الخلفية", blockers: "العوائق" },
  runtime: {
    title: "العمل في الخلفية",
    lead: "هل أعمال الوكلاء المجدولة وفي الانتظار تُعالَج فعلًا، وما الذي ينتظر، وما الذي يحتاج شخصًا. كل رقم هنا مقروء من قاعدة البيانات. العامل الذي لم يعمل أبدًا يظهر على أنه لم يعمل.",
    worker: {
      title: "العامل",
      status: {
        never_run: "لم يعمل أبدًا",
        healthy: "سليم",
        delayed: "متأخر",
        stopped: "متوقف",
      },
      explain: {
        never_run:
          "لم يستدعِ أي مجدوِل العامل من قبل. الأعمال تنتظر ولا شيء يعمل في الخلفية.",
        healthy:
          "عمل العامل خلال آخر 15 دقيقة. الأعمال في الانتظار والمجدولة تُعالَج.",
        delayed:
          "آخر تشغيل كان قبل 15 دقيقة إلى ساعتين. قد يكون المجدوِل متأخرًا أو محدودًا.",
        stopped:
          "آخر تشغيل كان قبل أكثر من ساعتين. الأعمال لا تُعالَج باستمرار. المجدوِل اليومي يبدو هكذا في معظم اليوم.",
      },
      lastTick: "آخر تشغيل",
      none: "لم يبلّغ أي عامل بعد.",
      scheduler:
        "اضبط CRON_SECRET و WORKER_TICK_URL ليتمكن مجدوِل من استدعاء العامل (العائق BLK-004).",
    },
    controls: {
      title: "التحكم بالمنصة",
      runningNow: "تقبل الأعمال. تبدأ المهام عند تشغيل العامل.",
      pausedNow:
        "متوقفة مؤقتًا. لا تبدأ أي مهمة. المهام الجارية تنتهي ولا يُقتل شيء.",
      pausedBy: "أُوقفت في",
      pause: "إيقاف كل العمل في الخلفية مؤقتًا",
      resume: "استئناف العمل في الخلفية",
      pauseNote: "يمكن إيقاف وكيل واحد من صفحته.",
      limits: "الحد الأقصى للمهام معًا: {jobs}، ولكل وكيل: {agent}.",
      failed: "لم ينجح ذلك ولم يتغير شيء.",
      saved: "تم الحفظ.",
    },
    queue: {
      label: "قائمة الانتظار",
      queued: "في الانتظار",
      running: "جارية",
      succeeded: "نجحت",
      failed: "فشلت",
      oldest: "أقدم مهمة مستحقة",
      expired: "عقود منتهية",
      none: "لا شيء في الانتظار.",
      minutes: "د",
    },
    model: {
      title: "استخدام النموذج اليوم (بالتوقيت العالمي)",
      configured: "مفتاح النموذج واسمه مضبوطان.",
      notConfigured:
        "لا يوجد نموذج مضبوط. يستخدم الوكلاء صياغة بسيطة (العائق BLK-001).",
      calls: "طلبات أُجيب عنها",
      failed: "فشلت أو رُفضت",
      tokens: "الرموز (دخل / خرج)",
      cost: "التكلفة التقديرية",
      notEstimated: "غير مقدّرة (لا أسعار مضبوطة)",
      limit: "الحد اليومي للرموز",
      limitIsDefault:
        "(الحد الافتراضي المدمج؛ اضبط ⁦GEMINI_DAILY_TOKEN_LIMIT⁩ لتغييره)",
    },
    findings: {
      title: "الملاحظات",
      lead: "ما لاحظته الفحوص المجدولة مع الدليل. الملاحظة بيان وليست إجراءً: الشخص يقرر ما يفعل.",
      none: "لا ملاحظات مفتوحة.",
      severity: {
        info: "معلومة",
        low: "منخفضة",
        medium: "متوسطة",
        high: "عالية",
      },
      status: {
        open: "مفتوحة",
        acknowledged: "تم الاطلاع",
        resolved: "تم الحل",
        dismissed: "تم التجاهل",
      },
      seen: "عدد مرات الظهور: {n}، وآخرها",
      acknowledge: "تم الاطلاع",
      resolve: "تم الحل",
      dismiss: "تجاهل",
      evidence: "الدليل",
    },
    schedules: {
      title: "الفحوص المجدولة",
      none: "لا يوجد جدول بعد. تُنشأ عند أول تشغيل للعامل.",
      every: "كل",
      next: "التشغيل التالي",
      last: "آخر إضافة للقائمة",
      never: "أبدًا",
      enabled: "مفعّل",
      disabled: "معطّل",
      disable: "إيقاف",
      enable: "تفعيل",
      runNow: "شغّل الآن",
      queuedNow: "أُضيفت للقائمة. تعمل عند التشغيل التالي للعامل.",
    },
    jobs: {
      title: "المهام الأخيرة",
      none: "لم تُضَف أي مهمة.",
      status: {
        queued: "في الانتظار",
        running: "جارية",
        succeeded: "نجحت",
        failed: "فشلت",
        cancelled: "أُلغيت",
      },
      attempts: "المحاولة",
      cancel: "إلغاء",
      retry: "إعادة المحاولة",
      systemJob: "المنصة",
      error: "الخطأ",
      result: "النتيجة",
      cancelAsked: "طُلب الإلغاء",
    },
    units: { minutes: "د", hours: "س", days: "ي" },
  },
  blockers: {
    title: "سجل العوائق",
    lead: "ما الناقص، ولماذا يهم، وما الذي يستمر في الأثناء، ومن عليه أن يتحرك. لا تُعرض القيم المؤقتة على أنها معلومات حقيقية.",
    search: "ابحث في العوائق",
    searchHint: "الرمز أو العنوان أو المجال أو الناقص",
    submit: "بحث",
    all: "الكل",
    openOnly: "المفتوحة فقط",
    none: "لا يوجد عائق مطابق.",
    count: "معروضة",
    missing: "الناقص",
    whyNeeded: "لماذا هو مطلوب",
    canContinue: "العمل الذي يستمر",
    proposed: "الحل المقترح",
    ownerAction: "إجراء المالك",
    blocks: "يوقف",
    affected: "يؤثر على",
    updated: "آخر تحديث",
    category: {
      credential: "بيانات اعتماد",
      integration: "تكامل",
      legal: "قانوني",
      business: "أعمال",
      data: "بيانات",
      infrastructure: "بنية تحتية",
      decision: "قرار",
    },
    status: {
      open: "مفتوح",
      workaround_available: "يوجد حل بديل",
      waiting_for_owner: "بانتظار المالك",
      waiting_for_provider: "بانتظار المزوّد",
      resolved: "تم الحل",
      not_applicable: "لم يعد ينطبق",
    },
    block: {
      development: "التطوير",
      testing: "الاختبار",
      integration: "التكامل",
      production: "الإنتاج",
    },
    note: "ملاحظة (اختياري)",
    change: "الحالة",
    save: "حفظ الحالة",
    saved: "تم الحفظ.",
    failed: "لم ينجح ذلك ولم يتغير شيء.",
  },
};

export const RUNTIME_COPY: Record<Locale, RuntimeCopy> = { en, ar };
