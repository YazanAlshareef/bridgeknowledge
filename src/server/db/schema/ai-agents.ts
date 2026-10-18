import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  aiAgentControlStateEnum,
  aiAgentDepartmentEnum,
  aiAgentEventTypeEnum,
  aiAgentImplementationStatusEnum,
  aiAgentTierEnum,
  aiApprovalStatusEnum,
  aiEventOutcomeEnum,
  aiExecutionStatusEnum,
  aiIntegrationCheckOutcomeEnum,
  aiTaskStatusEnum,
  aiTriggerKindEnum,
  aiWaitingOnEnum,
} from "./enums";
import { users } from "./identity";

/**
 * The AI agent registry (D-0036).
 *
 * A row here is a REGISTRY ENTRY: it says an agent is planned, or built, or
 * connected. It never says the agent is doing anything: what an agent is doing
 * right now is derived from `ai_agent_executions` (`deriveRuntimeStatus`) and is
 * not stored. `connected` is the one status that claims a live runtime, so the
 * database refuses it without a `connected_at`.
 */
export const aiAgents = pgTable(
  "ai_agents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stable slug, e.g. `visa`. What code and URLs use. */
    key: text("key").notNull().unique(),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar").notNull(),
    purposeEn: text("purpose_en").notNull(),
    purposeAr: text("purpose_ar").notNull(),
    responsibilitiesEn: text("responsibilities_en")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    responsibilitiesAr: text("responsibilities_ar")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    implementationStatus: aiAgentImplementationStatusEnum(
      "implementation_status",
    )
      .notNull()
      .default("planned"),
    /** What to restore when a disabled agent is enabled again. */
    previousImplementationStatus: aiAgentImplementationStatusEnum(
      "previous_implementation_status",
    ),
    controlState: aiAgentControlStateEnum("control_state")
      .notNull()
      .default("active"),
    /** Tool keys this agent MAY use. Policy, not proof that any is connected. */
    permittedTools: text("permitted_tools")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Systems it needs. Names only; nothing here holds a credential. */
    integrations: text("integrations")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Extra actions that need a human, on top of the platform's sensitive list. */
    approvalActions: text("approval_actions")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /**
     * Actions this agent must never take, even if one is also in
     * `permitted_tools` (the database refuses an overlap). D-0051.
     */
    prohibitedActions: text("prohibited_actions")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Where the agent sits in the organisation (D-0051): executive, lead, or task agent. */
    tier: aiAgentTierEnum("tier").notNull().default("task"),
    /** Null for a task agent not yet placed in a department. */
    department: aiAgentDepartmentEnum("department"),
    /** The lead (or, for a sub-agent, the task agent) this agent reports to. */
    parentAgentId: uuid("parent_agent_id"),
    /**
     * Which version of the built-in definition (`PLANNED_AI_AGENTS`) this row's
     * lists were last set from. When code ships a newer definition, the lists are
     * brought up to date and an event records the change.
     */
    definitionVersion: integer("definition_version").notNull().default(1),
    /** Set when a runtime attaches and reports; names it, e.g. a version. */
    runtimeLabel: text("runtime_label"),
    connectedAt: timestamp("connected_at", { withTimezone: true }),
    pauseRequestedAt: timestamp("pause_requested_at", { withTimezone: true }),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "ai_agents_definition_version_positive",
      sql`${table.definitionVersion} >= 1`,
    ),
    check(
      "ai_agents_key_format",
      sql`${table.key} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(${table.key}) <= 64`,
    ),
    // A disabled agent remembers what it was; an enabled one remembers nothing.
    check(
      "ai_agents_disabled_consistent",
      sql`(${table.implementationStatus} = 'disabled') = (${table.disabledAt} IS NOT NULL)
        AND (${table.implementationStatus} = 'disabled') = (${table.previousImplementationStatus} IS NOT NULL)
        AND ${table.previousImplementationStatus} IS DISTINCT FROM 'disabled'`,
    ),
    // `paused` is a backend-confirmed fact and carries its time; a requested
    // pause carries when it was requested.
    check(
      "ai_agents_pause_consistent",
      sql`(${table.controlState} = 'paused') = (${table.pausedAt} IS NOT NULL)
        AND (${table.controlState} <> 'pause_requested' OR ${table.pauseRequestedAt} IS NOT NULL)`,
    ),
    // The one status that claims a live runtime must have one.
    check(
      "ai_agents_connected_has_runtime",
      sql`${table.implementationStatus} <> 'connected' OR ${table.connectedAt} IS NOT NULL`,
    ),
    check(
      "ai_agents_lists_bounded",
      sql`cardinality(${table.permittedTools}) <= 100
        AND cardinality(${table.integrations}) <= 100
        AND cardinality(${table.approvalActions}) <= 100
        AND cardinality(${table.prohibitedActions}) <= 100`,
    ),
    // A prohibited action can never also be permitted.
    check(
      "ai_agents_tools_not_prohibited",
      sql`NOT (${table.permittedTools} && ${table.prohibitedActions})`,
    ),
    // The shape of the organisation. A trigger (see the migration) also checks
    // that the parent is the right kind and in the same department, and that
    // re-parenting cannot make a loop.
    foreignKey({
      name: "ai_agents_parent_fk",
      columns: [table.parentAgentId],
      foreignColumns: [table.id],
    }).onDelete("restrict"),
    index("ai_agents_parent_idx").on(table.parentAgentId),
    index("ai_agents_department_idx").on(table.department, table.tier),
    check(
      "ai_agents_org_shape",
      sql`(${table.tier} <> 'executive'
          OR (${table.department} = 'ceo' AND ${table.parentAgentId} IS NULL))
        AND (${table.tier} <> 'lead'
          OR (${table.department} IS NOT NULL AND ${table.department} <> 'ceo'
              AND ${table.parentAgentId} IS NOT NULL))
        AND (${table.tier} <> 'task' OR ${table.department} IS DISTINCT FROM 'ceo')
        AND ${table.parentAgentId} IS DISTINCT FROM ${table.id}`,
    ),
  ],
);

/**
 * One piece of work in the organisation's task tree (D-0051).
 *
 * A task is assigned to an agent, may have subtasks (`parent_task_id`, depth 0
 * to 3), and carries a short structured plan. It is NOT an execution: an
 * execution is one run, and a task's latest run is `execution_id`. A task is
 * created by exactly one of an agent or a person.
 */
export const aiAgentTasks = pgTable(
  "ai_agent_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** `TSK-` plus eight characters, shown to people. */
    reference: text("reference").notNull().unique(),
    parentTaskId: uuid("parent_task_id"),
    /** Set by a trigger from the parent, so a caller cannot get it wrong. */
    depth: smallint("depth").notNull().default(0),
    title: text("title").notNull(),
    goal: text("goal"),
    /** A bounded JSON array of `{ step, state }` (never prose reasoning). */
    plan: jsonb("plan")
      .notNull()
      .default(sql`'[]'::jsonb`),
    assigneeAgentId: uuid("assignee_agent_id")
      .notNull()
      .references(() => aiAgents.id, { onDelete: "restrict" }),
    createdByAgentId: uuid("created_by_agent_id").references(
      () => aiAgents.id,
      {
        onDelete: "restrict",
      },
    ),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    status: aiTaskStatusEnum("status").notNull().default("queued"),
    priority: smallint("priority").notNull().default(3),
    dueAt: timestamp("due_at", { withTimezone: true }),
    /** The latest run of this task, when one has started. */
    executionId: uuid("execution_id").references(() => aiAgentExecutions.id, {
      onDelete: "restrict",
    }),
    resultSummary: text("result_summary"),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "ai_agent_tasks_parent_fk",
      columns: [table.parentTaskId],
      foreignColumns: [table.id],
    }).onDelete("restrict"),
    index("ai_agent_tasks_parent_idx").on(table.parentTaskId),
    index("ai_agent_tasks_assignee_idx").on(
      table.assigneeAgentId,
      table.status,
    ),
    index("ai_agent_tasks_status_idx").on(table.status, table.createdAt),
    check(
      "ai_agent_tasks_reference_format",
      sql`${table.reference} ~ '^TSK-[A-Z0-9]{8}$'`,
    ),
    check(
      "ai_agent_tasks_text_bounded",
      sql`length(${table.title}) BETWEEN 1 AND 160
        AND (${table.goal} IS NULL OR length(${table.goal}) <= 1000)
        AND (${table.resultSummary} IS NULL OR length(${table.resultSummary}) <= 1000)
        AND (${table.failureReason} IS NULL OR length(${table.failureReason}) <= 500)`,
    ),
    check(
      "ai_agent_tasks_plan_bounded",
      sql`jsonb_typeof(${table.plan}) = 'array' AND jsonb_array_length(${table.plan}) <= 20`,
    ),
    check(
      "ai_agent_tasks_priority_range",
      sql`${table.priority} BETWEEN 1 AND 5`,
    ),
    check(
      "ai_agent_tasks_depth_matches_parent",
      sql`${table.depth} BETWEEN 0 AND 3 AND (${table.parentTaskId} IS NULL) = (${table.depth} = 0)`,
    ),
    // Never both an agent and a person. The service names exactly one when a
    // task is made; the person's reference may later be cleared (account
    // deletion sets it to null), so "neither" has to be allowed here.
    check(
      "ai_agent_tasks_creator_exclusive",
      sql`NOT (${table.createdByAgentId} IS NOT NULL AND ${table.createdByUserId} IS NOT NULL)`,
    ),
    check(
      "ai_agent_tasks_finished_iff_terminal",
      sql`(${table.finishedAt} IS NOT NULL) = (${table.status} IN ('done','failed','cancelled'))`,
    ),
    check(
      "ai_agent_tasks_started_when_working",
      sql`${table.status} IN ('queued','failed','cancelled') OR ${table.startedAt} IS NOT NULL`,
    ),
    check(
      "ai_agent_tasks_failed_has_reason",
      sql`${table.status} <> 'failed' OR ${table.failureReason} IS NOT NULL`,
    ),
  ],
);

/**
 * One execution of one task by one agent. Its `id` is the execution ID.
 *
 * A retry is a NEW row (`attempt` + 1, `retry_of_execution_id` pointing back), so
 * a failed attempt is never rewritten and its history survives. `current_step`,
 * `next_step` and `progress_*` hold only what the agent REPORTED: a null means
 * "not reported", which the UI shows as exactly that, never as a guess.
 */
export const aiAgentExecutions = pgTable(
  "ai_agent_executions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => aiAgents.id, { onDelete: "restrict" }),
    /** The caller's own id for the task. Attempts of one task share it. */
    taskId: text("task_id"),
    triggerKind: aiTriggerKindEnum("trigger_kind").notNull().default("manual"),
    triggerRef: text("trigger_ref"),
    status: aiExecutionStatusEnum("status").notNull().default("queued"),
    taskDescription: text("task_description").notNull(),
    intendedOutcome: text("intended_outcome"),
    currentStep: text("current_step"),
    nextStep: text("next_step"),
    lastAction: text("last_action"),
    progressCurrent: integer("progress_current"),
    progressTotal: integer("progress_total"),
    waitingOn: aiWaitingOnEnum("waiting_on"),
    waitingDetail: text("waiting_detail"),
    errorSummary: text("error_summary"),
    attempt: integer("attempt").notNull().default(1),
    retryOfExecutionId: uuid("retry_of_execution_id"),
    inputSummary: text("input_summary"),
    outputSummary: text("output_summary"),
    cancelRequestedAt: timestamp("cancel_requested_at", { withTimezone: true }),
    cancelRequestedByUserId: uuid("cancel_requested_by_user_id").references(
      () => users.id,
      { onDelete: "set null" },
    ),
    /** Only when the provider reports them; never estimated by us. */
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    /** Millionths of a US dollar, so a fraction of a cent is exact. */
    estimatedCostMicroUsd: bigint("estimated_cost_micro_usd", {
      mode: "number",
    }),
    usageSource: text("usage_source"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** The last time anything was reported; how a stalled run is noticed. */
    lastEventAt: timestamp("last_event_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // Named by hand: the generated name is longer than Postgres allows (63).
    foreignKey({
      name: "ai_agent_executions_retry_of_fk",
      columns: [table.retryOfExecutionId],
      foreignColumns: [table.id],
    }).onDelete("restrict"),
    // Attempts of one task are told apart by `attempt`; rows with no task id
    // never collide (NULLs are distinct).
    uniqueIndex("ai_agent_executions_task_attempt_uidx").on(
      table.agentId,
      table.taskId,
      table.attempt,
    ),
    // One failed attempt is retried at most once: a double click cannot fork it.
    uniqueIndex("ai_agent_executions_retry_of_uidx")
      .on(table.retryOfExecutionId)
      .where(sql`${table.retryOfExecutionId} IS NOT NULL`),
    index("ai_agent_executions_agent_created_idx").on(
      table.agentId,
      table.createdAt,
    ),
    index("ai_agent_executions_status_idx").on(table.status, table.createdAt),
    check(
      "ai_agent_executions_finished_iff_terminal",
      sql`(${table.finishedAt} IS NOT NULL) = (${table.status} IN ('succeeded','failed','cancelled'))`,
    ),
    // Nothing succeeds or runs without having started.
    check(
      "ai_agent_executions_started_when_running",
      sql`${table.status} IN ('queued','failed','cancelled') OR ${table.startedAt} IS NOT NULL`,
    ),
    check(
      "ai_agent_executions_progress_both_or_neither",
      sql`(${table.progressCurrent} IS NULL) = (${table.progressTotal} IS NULL)
        AND (${table.progressCurrent} IS NULL
          OR (${table.progressCurrent} >= 0 AND ${table.progressTotal} > 0
              AND ${table.progressCurrent} <= ${table.progressTotal}))`,
    ),
    check(
      "ai_agent_executions_waiting_consistent",
      sql`(${table.waitingOn} IS NULL OR ${table.status} IN ('running','waiting_approval'))
        AND (${table.status} <> 'waiting_approval' OR ${table.waitingOn} = 'approval')`,
    ),
    check(
      "ai_agent_executions_failed_has_error",
      sql`${table.status} <> 'failed' OR ${table.errorSummary} IS NOT NULL`,
    ),
    check(
      "ai_agent_executions_retry_consistent",
      sql`${table.attempt} >= 1 AND (${table.retryOfExecutionId} IS NULL) = (${table.attempt} = 1)`,
    ),
    check(
      "ai_agent_executions_usage_valid",
      sql`(${table.inputTokens} IS NULL) = (${table.outputTokens} IS NULL)
        AND (${table.inputTokens} IS NULL OR (${table.inputTokens} >= 0 AND ${table.outputTokens} >= 0))
        AND (${table.estimatedCostMicroUsd} IS NULL
          OR (${table.estimatedCostMicroUsd} >= 0 AND ${table.inputTokens} IS NOT NULL))`,
    ),
  ],
);

/**
 * The activity log: structured, redacted before it is written, and APPEND-ONLY.
 *
 * A trigger (see the migration) refuses UPDATE and DELETE, so history cannot be
 * quietly rewritten by a service that forgot a rule. `seq` is a strict order and
 * is what the live view compares to know whether anything is new.
 */
export const aiAgentEvents = pgTable(
  "ai_agent_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seq: bigint("seq", { mode: "number" })
      .notNull()
      .generatedAlwaysAsIdentity(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => aiAgents.id, { onDelete: "restrict" }),
    /** Null for events about the agent itself (paused, disabled, connected). */
    executionId: uuid("execution_id").references(() => aiAgentExecutions.id, {
      onDelete: "restrict",
    }),
    /** The organisation task this event is about (D-0051), when there is one. */
    orgTaskId: uuid("org_task_id").references(() => aiAgentTasks.id, {
      onDelete: "restrict",
    }),
    type: aiAgentEventTypeEnum("type").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** The administrator behind a control action or a decision; null for an agent's own report. */
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    toolKey: text("tool_key"),
    integration: text("integration"),
    outcome: aiEventOutcomeEnum("outcome"),
    summary: text("summary"),
    data: jsonb("data"),
  },
  (table) => [
    uniqueIndex("ai_agent_events_seq_uidx").on(table.seq),
    index("ai_agent_events_execution_idx").on(table.executionId, table.seq),
    index("ai_agent_events_agent_idx").on(table.agentId, table.seq),
    index("ai_agent_events_type_idx").on(table.type, table.seq),
    index("ai_agent_events_occurred_idx").on(table.occurredAt),
    check(
      "ai_agent_events_tool_has_key",
      sql`${table.type} NOT IN ('tool.requested','tool.executed') OR ${table.toolKey} IS NOT NULL`,
    ),
    check(
      "ai_agent_events_executed_has_outcome",
      sql`${table.type} <> 'tool.executed' OR ${table.outcome} IS NOT NULL`,
    ),
    // Only events about the agent itself may have neither an execution nor a task.
    check(
      "ai_agent_events_task_has_execution",
      sql`${table.type}::text LIKE 'agent.%' OR ${table.executionId} IS NOT NULL OR ${table.orgTaskId} IS NOT NULL`,
    ),
    index("ai_agent_events_org_task_idx").on(table.orgTaskId, table.seq),
  ],
);

/**
 * A sensitive action waiting for, or carrying, a person's decision.
 *
 * An approval authorises ONE action, once: using it moves it to `consumed`
 * inside the same transaction that lets the action run, so it cannot be replayed
 * (`ApprovalService.authorizeAction`). The database allows at most one open
 * (pending or approved) approval per execution and action.
 */
export const aiAgentApprovals = pgTable(
  "ai_agent_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => aiAgents.id, { onDelete: "restrict" }),
    executionId: uuid("execution_id")
      .notNull()
      .references(() => aiAgentExecutions.id, { onDelete: "restrict" }),
    actionKey: text("action_key").notNull(),
    description: text("description").notNull(),
    payloadSummary: text("payload_summary"),
    status: aiApprovalStatusEnum("status").notNull().default("pending"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    decidedByUserId: uuid("decided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    /** How the action went, once it has been used. */
    outcome: aiEventOutcomeEnum("outcome"),
  },
  (table) => [
    index("ai_agent_approvals_queue_idx").on(table.status, table.requestedAt),
    index("ai_agent_approvals_execution_idx").on(table.executionId),
    uniqueIndex("ai_agent_approvals_one_open_uidx")
      .on(table.executionId, table.actionKey)
      .where(sql`${table.status} IN ('pending','approved')`),
    check(
      "ai_agent_approvals_pending_undecided",
      sql`${table.status} <> 'pending' OR (${table.decidedAt} IS NULL AND ${table.decidedByUserId} IS NULL)`,
    ),
    // A person approves or rejects. (Cancelling by the system, when an execution
    // ends, has no person; cancelling by an administrator has one.)
    check(
      "ai_agent_approvals_decision_attributed",
      sql`${table.status} NOT IN ('approved','rejected','consumed')
        OR (${table.decidedAt} IS NOT NULL AND ${table.decidedByUserId} IS NOT NULL)`,
    ),
    check(
      "ai_agent_approvals_consumed_iff",
      sql`(${table.status} = 'consumed') = (${table.consumedAt} IS NOT NULL)
        AND (${table.outcome} IS NULL OR ${table.status} = 'consumed')`,
    ),
    check(
      "ai_agent_approvals_expiry_after_request",
      sql`${table.expiresAt} > ${table.requestedAt}`,
    ),
  ],
);

/**
 * The result of an integration check (D-0037): a real attempt to use a system an
 * agent depends on. "Configured" is read from the environment and proves
 * nothing; a row here is the only evidence that an integration worked, and it
 * says when. `skipped` means the check was not attempted (nothing configured).
 */
export const aiIntegrationChecks = pgTable(
  "ai_integration_checks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** A key from `AI_INTEGRATIONS`. */
    integrationKey: text("integration_key").notNull(),
    outcome: aiIntegrationCheckOutcomeEnum("outcome").notNull(),
    /** Safe to show an administrator: a kind and a sentence, never a response body. */
    detail: text("detail").notNull(),
    checkedAt: timestamp("checked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    checkedByUserId: uuid("checked_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("ai_integration_checks_latest_idx").on(
      table.integrationKey,
      table.checkedAt,
    ),
    check(
      "ai_integration_checks_key_format",
      sql`${table.integrationKey} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(${table.integrationKey}) <= 64`,
    ),
    check(
      "ai_integration_checks_detail_length",
      sql`length(${table.detail}) <= 300`,
    ),
  ],
);
