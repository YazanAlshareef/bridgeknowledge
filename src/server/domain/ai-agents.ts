/**
 * AI agents: the vocabularies, state machines and the planned registry.
 *
 * Pure. No I/O, no framework. The word "agent" already means a HUMAN advisor in
 * this codebase (`users.role = 'agent'`, `agent_links`); everything here is an
 * AI agent and is named `ai_agent*` so the two cannot be confused.
 *
 * Two things are kept apart on purpose:
 *
 *  - IMPLEMENTATION status is a fact about the product: is there code for this
 *    agent, and is a runtime attached to the monitoring? It is stored.
 *  - RUNTIME status is a fact about right now. It is NEVER stored: it is derived
 *    from the agent's executions (`deriveRuntimeStatus`), so registering an
 *    agent cannot make it look busy.
 */

/** Is there code for this agent, and has a runtime attached? */
export const AI_AGENT_IMPLEMENTATION_STATUSES = [
  "planned",
  "in_development",
  "implemented",
  "connected",
  "disabled",
] as const;
export type AiAgentImplementationStatus =
  (typeof AI_AGENT_IMPLEMENTATION_STATUSES)[number];

/**
 * An administrator's pause. `pause_requested` means "do not start anything new
 * and stop once what is in flight finishes"; it becomes `paused` only when the
 * backend has seen the last in-flight execution end. It is never `paused`
 * just because someone asked.
 */
export const AI_AGENT_CONTROL_STATES = [
  "active",
  "pause_requested",
  "paused",
] as const;
export type AiAgentControlState = (typeof AI_AGENT_CONTROL_STATES)[number];

/** What an agent is doing now. Derived, never stored. */
export const AI_AGENT_RUNTIME_STATUSES = [
  "idle",
  "running",
  "waiting_for_approval",
  "succeeded",
  "failed",
  "paused",
] as const;
export type AiAgentRuntimeStatus = (typeof AI_AGENT_RUNTIME_STATUSES)[number];

export const AI_EXECUTION_STATUSES = [
  "queued",
  "running",
  "waiting_approval",
  "succeeded",
  "failed",
  "cancelled",
] as const;
export type AiExecutionStatus = (typeof AI_EXECUTION_STATUSES)[number];

const EXECUTION_TRANSITIONS: Record<
  AiExecutionStatus,
  readonly AiExecutionStatus[]
> = {
  queued: ["running", "failed", "cancelled"],
  running: ["waiting_approval", "succeeded", "failed", "cancelled"],
  waiting_approval: ["running", "failed", "cancelled"],
  succeeded: [],
  failed: [],
  cancelled: [],
};

export function canTransitionExecution(
  from: AiExecutionStatus,
  to: AiExecutionStatus,
): boolean {
  return EXECUTION_TRANSITIONS[from].includes(to);
}

export function isTerminalExecution(status: AiExecutionStatus): boolean {
  return EXECUTION_TRANSITIONS[status].length === 0;
}

/** Statuses an execution can be "in flight" in (accepted, not yet finished). */
export const AI_EXECUTION_IN_FLIGHT = [
  "queued",
  "running",
  "waiting_approval",
] as const satisfies readonly AiExecutionStatus[];

export const AI_EXECUTION_TERMINAL = [
  "succeeded",
  "failed",
  "cancelled",
] as const satisfies readonly AiExecutionStatus[];

/** What an execution is blocked on, when it is. Reported, never guessed. */
export const AI_WAITING_ON = ["tool", "service", "approval"] as const;
export type AiWaitingOn = (typeof AI_WAITING_ON)[number];

export const AI_TRIGGER_KINDS = ["manual", "schedule", "event", "api"] as const;
export type AiTriggerKind = (typeof AI_TRIGGER_KINDS)[number];

/** Structured activity events. Append-only. */
export const AI_AGENT_EVENT_TYPES = [
  "task.created",
  "task.started",
  "task.progress",
  "tool.requested",
  "tool.executed",
  "approval.requested",
  "approval.decided",
  "task.succeeded",
  "task.failed",
  "task.retried",
  "task.cancel_requested",
  "task.cancelled",
  "agent.connected",
  "agent.config_changed",
  "agent.pause_requested",
  "agent.paused",
  "agent.resumed",
  "agent.disabled",
  "agent.enabled",
  // D-0051: the organisation layer reports into the same log.
  "org.task_created",
  "org.task_assigned",
  "org.task_status",
  "org.decision_recorded",
  "org.contact_drafted",
  "org.contact_status",
  "org.code_change_recorded",
] as const;
export type AiAgentEventType = (typeof AI_AGENT_EVENT_TYPES)[number];

export const AI_EVENT_OUTCOMES = ["success", "failure"] as const;
export type AiEventOutcome = (typeof AI_EVENT_OUTCOMES)[number];

export const AI_APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "consumed",
] as const;
export type AiApprovalStatus = (typeof AI_APPROVAL_STATUSES)[number];

const APPROVAL_TRANSITIONS: Record<
  AiApprovalStatus,
  readonly AiApprovalStatus[]
> = {
  pending: ["approved", "rejected", "cancelled"],
  // An approval authorises ONE action, once. An administrator may still
  // withdraw it before it is used.
  approved: ["consumed", "cancelled"],
  rejected: [],
  cancelled: [],
  consumed: [],
};

export function canTransitionApproval(
  from: AiApprovalStatus,
  to: AiApprovalStatus,
): boolean {
  return APPROVAL_TRANSITIONS[from].includes(to);
}

/**
 * Actions that ALWAYS need a human, whatever an agent's configuration says.
 * An agent's own list can add to this; it can never remove from it.
 */
export const SENSITIVE_ACTIONS = [
  "email.send_marketing",
  "message.send_customer",
  "message.send_college",
  "booking.confirm_paid",
  "refund.issue",
  "price.change_published",
  "customer_record.modify",
  "data.upload_sensitive",
  "data.export_sensitive",
  "data.delete_sensitive",
  // D-0051: publishing, spending, merging and deploying also wait for a person.
  "content.publish",
  "contact.send",
  "spend.money",
  "git.merge",
  "deploy.production",
] as const;
export type SensitiveAction = (typeof SENSITIVE_ACTIONS)[number];

export function requiresApproval(
  agentApprovalActions: readonly string[],
  actionKey: string,
): boolean {
  return (
    (SENSITIVE_ACTIONS as readonly string[]).includes(actionKey) ||
    agentApprovalActions.includes(actionKey)
  );
}

export interface RuntimeInput {
  implementationStatus: AiAgentImplementationStatus;
  controlState: AiAgentControlState;
  /** Statuses of the agent's accepted, unfinished executions. */
  inFlight: readonly AiExecutionStatus[];
  /** Status of its most recently finished execution, if any. */
  lastFinished: "succeeded" | "failed" | "cancelled" | null;
}

/**
 * What an agent is doing right now, from its executions alone.
 *
 * `null` means there is no runtime status to report: a planned or
 * in-development agent has nothing attached, and a disabled one is not
 * running. The UI shows that as "not running", never as "idle".
 */
export function deriveRuntimeStatus(
  input: RuntimeInput,
): AiAgentRuntimeStatus | null {
  const { implementationStatus, controlState, inFlight, lastFinished } = input;
  if (
    implementationStatus === "planned" ||
    implementationStatus === "in_development"
  ) {
    return null;
  }
  // Work already accepted is reported honestly even after a disable or a
  // pause request: it has not stopped until it says so.
  if (inFlight.includes("running")) return "running";
  if (inFlight.includes("waiting_approval")) return "waiting_for_approval";
  if (controlState === "paused") return "paused";
  if (implementationStatus === "disabled") return null;
  if (lastFinished === "failed") return "failed";
  if (lastFinished === "succeeded") return "succeeded";
  return "idle";
}

export type TaskRefusal =
  | { ok: true }
  | { ok: false; reason: "not_implemented" | "disabled" | "paused" };

/** Whether an agent may accept a NEW task. */
export function agentAcceptsTasks(
  input: Pick<RuntimeInput, "implementationStatus" | "controlState">,
): TaskRefusal {
  if (input.implementationStatus === "disabled") {
    return { ok: false, reason: "disabled" };
  }
  if (
    input.implementationStatus === "planned" ||
    input.implementationStatus === "in_development"
  ) {
    return { ok: false, reason: "not_implemented" };
  }
  if (input.controlState !== "active") return { ok: false, reason: "paused" };
  return { ok: true };
}

/**
 * Whether an agent has been stopped: disabled, or anything but `active`
 * (paused, or a pause requested), WHATEVER its implementation status. A planned
 * agent that is paused is paused; `agentAcceptsTasks` would call it "not
 * implemented" first and so hide the switch.
 */
export function agentStoppedReason(
  input: Pick<RuntimeInput, "implementationStatus" | "controlState">,
): "disabled" | "paused" | null {
  if (input.implementationStatus === "disabled") return "disabled";
  if (input.controlState !== "active") return "paused";
  return null;
}

export interface PlannedAiAgent {
  key: string;
  /**
   * Raised whenever the lists below change in code. A registry row made from an
   * older version is brought up to date (and the change is logged), so shipping
   * a better definition does not need a hand-written data migration.
   */
  definitionVersion: number;
  nameEn: string;
  nameAr: string;
  purposeEn: string;
  purposeAr: string;
  responsibilitiesEn: readonly string[];
  responsibilitiesAr: readonly string[];
  implementationStatus: "planned";
  /** What the agent WILL be allowed to use. Policy, not a live connection. */
  permittedTools: readonly string[];
  /** Systems it will need. Nothing here is connected today. */
  integrations: readonly string[];
  /** Extra actions that need a human, beyond `SENSITIVE_ACTIONS`. */
  approvalActions: readonly string[];
}

/**
 * The eight agents the platform plans. This is a REGISTRY OF INTENT: every
 * entry starts `planned`, with no runtime. None of these is a working agent.
 */
export const PLANNED_AI_AGENTS: readonly PlannedAiAgent[] = [
  {
    key: "marketing",
    definitionVersion: 1,
    nameEn: "Marketing Agent",
    nameAr: "وكيل التسويق",
    purposeEn: "Drafts advertising content and marketing emails.",
    purposeAr: "يكتب المحتوى الإعلاني ورسائل التسويق بالبريد الإلكتروني.",
    responsibilitiesEn: [
      "Draft advertising copy for approved campaigns",
      "Draft marketing emails for a person to review",
      "Send a marketing email only after a person approves it",
    ],
    responsibilitiesAr: [
      "كتابة نصوص إعلانية للحملات الموافَق عليها",
      "كتابة مسودات رسائل التسويق ليراجعها شخص",
      "إرسال رسالة تسويقية فقط بعد موافقة شخص",
    ],
    implementationStatus: "planned",
    permittedTools: [
      "content.draft",
      "email.draft",
      "catalogue.read",
      "email.send_marketing",
    ],
    integrations: ["Email provider"],
    approvalActions: ["content.publish"],
  },
  {
    key: "omnichannel-support",
    definitionVersion: 2,
    nameEn: "Omnichannel Support Agent",
    nameAr: "وكيل الدعم متعدد القنوات",
    purposeEn: "Replies to customers across the supported channels.",
    purposeAr: "يرد على العملاء عبر القنوات المدعومة.",
    responsibilitiesEn: [
      "Answer common questions from approved knowledge",
      "Answer in text on the website; other channels are not built",
      "Hand the conversation to a person when it cannot answer",
    ],
    responsibilitiesAr: [
      "الإجابة عن الأسئلة الشائعة من المعلومات الموافَق عليها",
      "الإجابة بالنص في الموقع؛ القنوات الثانية غير مبنية",
      "تحويل المحادثة إلى شخص عندما لا يستطيع الإجابة",
    ],
    implementationStatus: "planned",
    // Version 2 (D-0038): website text only. It reads verified public
    // knowledge and the asker's own application; it sends nothing. Channel
    // tools return with the channels.
    permittedTools: ["knowledge.search", "application.read"],
    integrations: ["knowledge-base", "catalogue"],
    approvalActions: [],
  },
  {
    key: "sales-advisor",
    definitionVersion: 2,
    nameEn: "Sales Advisor Agent",
    nameAr: "وكيل المساعد الذكي",
    purposeEn: "Consults with students and recommends schools and courses.",
    purposeAr: "يسأل الطلاب عن أهدافهم ويعرض عليهم معاهد ودورات من الكتالوج.",
    responsibilitiesEn: [
      "Ask a student about goals, budget and length of study",
      "Recommend schools and courses from the published catalogue",
      "Never invent prices, ratings or availability",
    ],
    responsibilitiesAr: [
      "سؤال الطالب عن هدفه وميزانيته ومدة دراسته",
      "عرض معاهد ودورات من الكتالوج المنشور",
      "عدم اختلاق أسعار أو تقييمات أو توفر",
    ],
    implementationStatus: "planned",
    // Version 2 (D-0037): the first release reads the catalogue and words its
    // findings; it sends nothing. `message.send_customer` and `student.read`
    // return when there is something to send or read.
    permittedTools: ["catalogue.search", "model.generate"],
    integrations: ["catalogue", "gemini"],
    approvalActions: [],
  },
  {
    key: "admissions",
    definitionVersion: 2,
    nameEn: "Admissions Agent",
    nameAr: "وكيل القبول",
    purposeEn: "Handles college communications and admissions coordination.",
    purposeAr: "يتولى التواصل مع المعاهد وتنسيق القبول.",
    responsibilitiesEn: [
      "Prepare messages to colleges about an application",
      "Track what each college is still waiting for",
      "Send a message to a college only after a person approves it",
    ],
    responsibilitiesAr: [
      "تجهيز الرسائل الموجهة للمعاهد بخصوص الطلبات",
      "متابعة ما ينتظره كل معهد",
      "إرسال رسالة لمعهد فقط بعد موافقة شخص",
    ],
    implementationStatus: "planned",
    // Version 2 (D-0040): drafts for staff review. It reads an application and
    // the published catalogue, writes a draft and flags what is missing or
    // conflicting. It sends nothing: `message.send_college` and
    // `customer_record.modify` stay out of the list until an email provider
    // exists and a person has approved sending.
    permittedTools: [
      "application.read",
      "catalogue.read",
      "message.draft",
      "ticket.escalate",
    ],
    integrations: ["catalogue"],
    approvalActions: [],
  },
  {
    key: "visa",
    definitionVersion: 1,
    nameEn: "Visa Agent",
    nameAr: "وكيل إرشادات التأشيرة",
    purposeEn:
      "Explains visa requirements and guides document preparation. It guides only: it does not decide, approve or grant visas.",
    purposeAr:
      "يشرح متطلبات التأشيرة ويرشد إلى تجهيز المستندات. هو يرشد فقط ولا يقرر ولا يوافق ولا يمنح تأشيرات.",
    responsibilitiesEn: [
      "Explain published visa requirements for a destination",
      "List the documents a student usually needs to prepare",
      "Point to the official authority for the final answer",
    ],
    responsibilitiesAr: [
      "شرح متطلبات التأشيرة المنشورة للوجهة",
      "ذكر المستندات التي يحتاج الطالب عادة إلى تجهيزها",
      "الإحالة إلى الجهة الرسمية للحصول على الإجابة النهائية",
    ],
    implementationStatus: "planned",
    permittedTools: [
      "visa.requirements_read",
      "knowledge.search",
      "message.draft",
      "message.send_customer",
      "data.upload_sensitive",
    ],
    integrations: ["Visa information source", "Document storage"],
    approvalActions: [],
  },
  {
    key: "student-care",
    definitionVersion: 1,
    nameEn: "Student Care Agent",
    nameAr: "وكيل رعاية الطلاب",
    purposeEn: "Follows up with students and helps with travel arrangements.",
    purposeAr: "يتابع الطلاب ويساعد في ترتيبات السفر.",
    responsibilitiesEn: [
      "Check in with students at each stage of the journey",
      "Help with travel arrangements a student asks for",
      "Escalate anything urgent to a person",
    ],
    responsibilitiesAr: [
      "الاطمئنان على الطلاب في كل مرحلة من مسار الطلب",
      "المساعدة في ترتيبات السفر التي يطلبها الطالب",
      "تحويل أي أمر عاجل إلى شخص",
    ],
    implementationStatus: "planned",
    permittedTools: [
      "student.read",
      "application.read",
      "message.draft",
      "ticket.escalate",
      "message.send_customer",
      "booking.confirm_paid",
    ],
    integrations: ["Messaging channels", "Travel providers"],
    approvalActions: [],
  },
  {
    key: "complaints",
    definitionVersion: 2,
    nameEn: "Complaints Resolution Agent",
    nameAr: "وكيل حل الشكاوى",
    purposeEn: "Handles complaints and escalates them to people.",
    purposeAr: "يتعامل مع الشكاوى ويحوّلها إلى المختصين.",
    responsibilitiesEn: [
      "Record each complaint and what the customer wants",
      "Propose a resolution for a person to approve",
      "Escalate serious complaints immediately",
    ],
    responsibilitiesAr: [
      "تسجيل كل شكوى وما يطلبه العميل",
      "اقتراح حل ليوافق عليه شخص",
      "تصعيد الشكاوى الجدية فورًا",
    ],
    implementationStatus: "planned",
    // Version 2 (D-0039): rule-based triage and a draft for staff. It sends
    // nothing and decides nothing about money; `message.send_customer` and
    // `refund.issue` stay out of the list until a channel and payments exist.
    permittedTools: ["complaint.triage", "knowledge.search", "ticket.escalate"],
    integrations: ["knowledge-base"],
    approvalActions: [],
  },
  {
    key: "pricing-data",
    definitionVersion: 1,
    nameEn: "Pricing and Database Agent",
    nameAr: "وكيل الأسعار وقاعدة البيانات",
    purposeEn: "Maintains approved pricing and catalogue data.",
    purposeAr: "يحافظ على الأسعار الموافَق عليها وبيانات الكتالوج.",
    responsibilitiesEn: [
      "Propose price and catalogue updates for review",
      "Apply an update only after a person approves it",
      "Never convert or compare prices across currencies",
    ],
    responsibilitiesAr: [
      "اقتراح تحديثات الأسعار والكتالوج للمراجعة",
      "تطبيق التحديث فقط بعد موافقة شخص",
      "عدم تحويل الأسعار أو مقارنتها بين العملات",
    ],
    implementationStatus: "planned",
    permittedTools: [
      "catalogue.read",
      "price.propose",
      "price.change_published",
      "data.export_sensitive",
    ],
    integrations: ["Catalogue database"],
    approvalActions: [],
  },
];

// --- integrations (D-0037) ------------------------------------------------

export const AI_INTEGRATION_CHECK_OUTCOMES = [
  "ok",
  "failed",
  "skipped",
] as const;
export type AiIntegrationCheckOutcome =
  (typeof AI_INTEGRATION_CHECK_OUTCOMES)[number];

export interface AiIntegrationDefinition {
  key: string;
  nameEn: string;
  nameAr: string;
  /** Whether the platform has any code for it. `false` is "planned", not "down". */
  built: boolean;
  /** Names of the settings it needs, for the administrator's instructions. Never values. */
  requires: readonly string[];
  noteEn: string;
  noteAr: string;
}

/**
 * Every system an agent may one day depend on. Only the first two exist in
 * code. The rest are listed so nobody mistakes a planned integration for a
 * missing one; they are `not_built` until someone builds and checks them.
 */
export const AI_INTEGRATIONS: readonly AiIntegrationDefinition[] = [
  {
    key: "catalogue",
    nameEn: "School catalogue",
    nameAr: "كتالوج المعاهد",
    built: true,
    requires: [],
    noteEn: "The platform's own published schools and courses.",
    noteAr: "المعاهد والدورات المنشورة في المنصة نفسها.",
  },
  {
    key: "gemini",
    nameEn: "Google Gemini (language model)",
    nameAr: "جوجل جيميني (نموذج لغوي)",
    built: true,
    requires: ["GEMINI_API_KEY", "GEMINI_MODEL"],
    noteEn: "Optional. Without it the agents answer from the catalogue alone.",
    noteAr: "اختياري. بدونه تجاوب الوكلاء من الكتالوج فقط.",
  },
  {
    key: "knowledge-base",
    nameEn: "Knowledge base",
    nameAr: "قاعدة المعرفة",
    built: true,
    requires: [],
    noteEn:
      "Verified articles the support agent may quote. Needs at least one verified public article.",
    noteAr:
      "مقالات موثّقة يقدر وكيل الدعم يقتبس منها. تحتاج مقالة عامة موثّقة وحدة على الأقل.",
  },
  {
    key: "email",
    nameEn: "Email sending",
    nameAr: "إرسال البريد الإلكتروني",
    built: false,
    requires: [],
    noteEn: "No email provider has been chosen.",
    noteAr: "ما تم اختيار مزوّد بريد إلكتروني.",
  },
  {
    key: "almatar",
    nameEn: "Almatar flight search",
    nameAr: "المطار لبحث الرحلات",
    built: false,
    requires: [],
    noteEn: "Needs API access and documentation from Almatar.",
    noteAr: "يحتاج صلاحية وتوثيق API من المطار.",
  },
  {
    key: "college-channels",
    nameEn: "College communication channels",
    nameAr: "قنوات التواصل مع المعاهد",
    built: false,
    requires: [],
    noteEn: "Not built.",
    noteAr: "غير مبني.",
  },
  {
    key: "payments",
    nameEn: "Payments and bookings",
    nameAr: "الدفع والحجوزات",
    built: false,
    requires: [],
    noteEn: "Not built. Anything involving money will need approval.",
    noteAr: "غير مبني. أي شي فيه فلوس يحتاج موافقة.",
  },
] as const;

export type AiIntegrationHealth =
  | "not_built"
  | "not_configured"
  | "configured_untested"
  | "verified"
  | "stale"
  | "failing";

/** How long a good check counts as current. */
export const INTEGRATION_FRESH_DAYS = 7;

/**
 * What can honestly be said about an integration. "Configured" only means the
 * settings exist; `verified` needs a real, recent, successful check.
 */
export function deriveIntegrationHealth(input: {
  built: boolean;
  configured: boolean;
  lastCheck: { outcome: AiIntegrationCheckOutcome; at: Date } | null;
  now?: Date;
}): AiIntegrationHealth {
  if (!input.built) return "not_built";
  if (!input.configured) return "not_configured";
  const last = input.lastCheck;
  if (!last || last.outcome === "skipped") return "configured_untested";
  if (last.outcome === "failed") return "failing";
  const age = (input.now ?? new Date()).getTime() - last.at.getTime();
  return age > INTEGRATION_FRESH_DAYS * 86_400_000 ? "stale" : "verified";
}
