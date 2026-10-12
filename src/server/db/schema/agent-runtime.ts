import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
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

import { aiAgentExecutions, aiAgents } from "./ai-agents";
import { users } from "./identity";

/**
 * The agent runtime (D-0046): a durable queue, schedules, worker heartbeats,
 * findings and the blocker register. Postgres is the only source of truth; no
 * state lives in a process, a browser or a terminal.
 */

/** One row of settings: the global pause and the concurrency caps. */
export const aiRuntimeSettings = pgTable(
  "ai_runtime_settings",
  {
    id: smallint("id").primaryKey().default(1),
    /** While true, no job starts. Running jobs finish; nothing is killed. */
    paused: boolean("paused").notNull().default(false),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    pausedByUserId: uuid("paused_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    pauseReason: text("pause_reason"),
    maxConcurrentJobs: integer("max_concurrent_jobs").notNull().default(2),
    maxConcurrentPerAgent: integer("max_concurrent_per_agent")
      .notNull()
      .default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("ai_runtime_settings_singleton", sql`${table.id} = 1`),
    check(
      "ai_runtime_settings_caps",
      sql`${table.maxConcurrentJobs} BETWEEN 1 AND 10
        AND ${table.maxConcurrentPerAgent} BETWEEN 1 AND 5`,
    ),
    check(
      "ai_runtime_settings_pause_consistent",
      sql`${table.paused} = (${table.pausedAt} IS NOT NULL)`,
    ),
    check(
      "ai_runtime_settings_reason_length",
      sql`${table.pauseReason} IS NULL OR length(${table.pauseReason}) <= 300`,
    ),
  ],
);

/**
 * A unit of background work. `agent_key` is null for platform maintenance (a
 * sweeper, a configuration check) that belongs to no business agent.
 *
 * A worker CLAIMS a job by moving it to `running` with a lease
 * (`locked_until`). A worker that dies leaves an expired lease; the next tick
 * requeues the job (or fails it when attempts are used up). `attempts` counts
 * claims, so a job that crashes its worker every time still ends.
 */
export const aiAgentJobs = pgTable(
  "ai_agent_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentKey: text("agent_key").references(() => aiAgents.key, {
      onDelete: "restrict",
    }),
    kind: text("kind").notNull(),
    payload: jsonb("payload")
      .notNull()
      .default(sql`'{}'::jsonb`),
    status: text("status").notNull().default("queued"),
    /** Lower runs first. */
    priority: integer("priority").notNull().default(100),
    runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    timeoutSeconds: integer("timeout_seconds").notNull().default(60),
    /** While a job with this key is queued or running, a second is refused. */
    dedupeKey: text("dedupe_key"),
    /** `schedule@epochSeconds`. Unique for ever: a slot runs at most once. */
    scheduleSlot: text("schedule_slot"),
    lockedBy: text("locked_by"),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
    executionId: uuid("execution_id").references(() => aiAgentExecutions.id, {
      onDelete: "restrict",
    }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    cancelRequestedAt: timestamp("cancel_requested_at", {
      withTimezone: true,
    }),
    /** Redacted. Never a stack trace, a key or a customer's words. */
    lastError: text("last_error"),
    resultSummary: text("result_summary"),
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
    index("ai_agent_jobs_claim_idx").on(
      table.status,
      table.priority,
      table.runAt,
    ),
    index("ai_agent_jobs_agent_idx").on(table.agentKey, table.status),
    index("ai_agent_jobs_created_idx").on(table.createdAt),
    uniqueIndex("ai_agent_jobs_dedupe_active_uidx")
      .on(table.dedupeKey)
      .where(
        sql`${table.dedupeKey} IS NOT NULL AND ${table.status} IN ('queued','running')`,
      ),
    uniqueIndex("ai_agent_jobs_schedule_slot_uidx")
      .on(table.scheduleSlot)
      .where(sql`${table.scheduleSlot} IS NOT NULL`),
    check(
      "ai_agent_jobs_status_valid",
      sql`${table.status} IN ('queued','running','succeeded','failed','cancelled')`,
    ),
    check(
      "ai_agent_jobs_kind_format",
      sql`${table.kind} ~ '^[a-z0-9]+([._-][a-z0-9]+)*$' AND length(${table.kind}) <= 120`,
    ),
    check(
      "ai_agent_jobs_limits",
      sql`${table.maxAttempts} BETWEEN 1 AND 10
        AND ${table.attempts} BETWEEN 0 AND ${table.maxAttempts}
        AND ${table.timeoutSeconds} BETWEEN 5 AND 900
        AND octet_length(${table.payload}::text) <= 8000`,
    ),
    // A running job has an owner and a lease; nothing else does.
    check(
      "ai_agent_jobs_running_has_lease",
      sql`(${table.status} = 'running') = (${table.lockedBy} IS NOT NULL AND ${table.lockedUntil} IS NOT NULL)`,
    ),
    check(
      "ai_agent_jobs_finished_iff_terminal",
      sql`(${table.finishedAt} IS NOT NULL) = (${table.status} IN ('succeeded','failed','cancelled'))`,
    ),
    check(
      "ai_agent_jobs_failed_has_error",
      sql`${table.status} <> 'failed' OR ${table.lastError} IS NOT NULL`,
    ),
    check(
      "ai_agent_jobs_text_lengths",
      sql`(${table.lastError} IS NULL OR length(${table.lastError}) <= 1000)
        AND (${table.resultSummary} IS NULL OR length(${table.resultSummary}) <= 500)
        AND (${table.dedupeKey} IS NULL OR length(${table.dedupeKey}) <= 200)`,
    ),
  ],
);

/** A recurring job. Due schedules are turned into jobs by the worker tick. */
export const aiAgentSchedules = pgTable(
  "ai_agent_schedules",
  {
    key: text("key").primaryKey(),
    agentKey: text("agent_key").references(() => aiAgents.key, {
      onDelete: "restrict",
    }),
    kind: text("kind").notNull(),
    description: text("description").notNull(),
    payload: jsonb("payload")
      .notNull()
      .default(sql`'{}'::jsonb`),
    intervalSeconds: integer("interval_seconds").notNull(),
    timeoutSeconds: integer("timeout_seconds").notNull().default(60),
    maxAttempts: integer("max_attempts").notNull().default(3),
    enabled: boolean("enabled").notNull().default(true),
    nextRunAt: timestamp("next_run_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastEnqueuedAt: timestamp("last_enqueued_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "ai_agent_schedules_key_format",
      sql`${table.key} ~ '^[a-z0-9]+([._-][a-z0-9]+)*$' AND length(${table.key}) <= 120`,
    ),
    check(
      "ai_agent_schedules_interval",
      sql`${table.intervalSeconds} BETWEEN 60 AND 2592000
        AND ${table.timeoutSeconds} BETWEEN 5 AND 900
        AND ${table.maxAttempts} BETWEEN 1 AND 10`,
    ),
    check(
      "ai_agent_schedules_payload_size",
      sql`octet_length(${table.payload}::text) <= 8000`,
    ),
  ],
);

/** The last thing each worker reported. A missing or old row means no worker. */
export const aiWorkerHeartbeats = pgTable(
  "ai_worker_heartbeats",
  {
    worker: text("worker").primaryKey(),
    lastTickAt: timestamp("last_tick_at", { withTimezone: true }).notNull(),
    lastTickMs: integer("last_tick_ms").notNull().default(0),
    lastJobsRun: integer("last_jobs_run").notNull().default(0),
    lastJobsFailed: integer("last_jobs_failed").notNull().default(0),
    lastRecovered: integer("last_recovered").notNull().default(0),
    lastError: text("last_error"),
    ticks: bigint("ticks", { mode: "number" }).notNull().default(0),
  },
  (table) => [
    check(
      "ai_worker_heartbeats_error_length",
      sql`${table.lastError} IS NULL OR length(${table.lastError}) <= 500`,
    ),
  ],
);

/**
 * Something an agent noticed, with the evidence. Findings are not actions: a
 * person decides what, if anything, to do. `dedupe_key` makes the same problem
 * one row that is seen again and again, not a flood.
 */
export const aiAgentFindings = pgTable(
  "ai_agent_findings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentKey: text("agent_key").references(() => aiAgents.key, {
      onDelete: "restrict",
    }),
    kind: text("kind").notNull(),
    severity: text("severity").notNull().default("low"),
    title: text("title").notNull(),
    detail: text("detail").notNull(),
    /** Counts and identifiers. Never customer text. */
    evidence: jsonb("evidence")
      .notNull()
      .default(sql`'{}'::jsonb`),
    dedupeKey: text("dedupe_key").notNull(),
    status: text("status").notNull().default("open"),
    occurrences: integer("occurrences").notNull().default(1),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedByUserId: uuid("resolved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("ai_agent_findings_dedupe_uidx").on(table.dedupeKey),
    index("ai_agent_findings_open_idx").on(table.status, table.severity),
    check(
      "ai_agent_findings_severity",
      sql`${table.severity} IN ('info','low','medium','high')`,
    ),
    check(
      "ai_agent_findings_status",
      sql`${table.status} IN ('open','acknowledged','resolved','dismissed')`,
    ),
    check(
      "ai_agent_findings_resolved_iff",
      sql`(${table.resolvedAt} IS NOT NULL) = (${table.status} IN ('resolved','dismissed'))`,
    ),
    check(
      "ai_agent_findings_lengths",
      sql`length(${table.title}) BETWEEN 1 AND 200
        AND length(${table.detail}) BETWEEN 1 AND 1000
        AND length(${table.dedupeKey}) BETWEEN 1 AND 200
        AND octet_length(${table.evidence}::text) <= 8000`,
    ),
  ],
);

/** The blocker register: what is missing, why, what continues, who must act. */
export const projectBlockers = pgTable(
  "project_blockers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** BLK-001. What people say out loud and what the docs cite. */
    key: text("key").notNull().unique(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    affected: text("affected").notNull(),
    missing: text("missing").notNull(),
    whyNeeded: text("why_needed").notNull(),
    canContinue: text("can_continue").notNull(),
    proposedResolution: text("proposed_resolution"),
    blocks: text("blocks")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    ownerAction: text("owner_action").notNull(),
    status: text("status").notNull().default("open"),
    /** An administrator's note when they change the status. */
    statusNote: text("status_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    updatedByUserId: uuid("updated_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("project_blockers_status_idx").on(table.status, table.category),
    check(
      "project_blockers_key_format",
      sql`${table.key} ~ '^BLK-[0-9]{3,4}$'`,
    ),
    check(
      "project_blockers_category",
      sql`${table.category} IN ('credential','integration','legal','business','data','infrastructure','decision')`,
    ),
    check(
      "project_blockers_status",
      sql`${table.status} IN ('open','workaround_available','waiting_for_owner','waiting_for_provider','resolved','not_applicable')`,
    ),
    check(
      "project_blockers_blocks",
      sql`${table.blocks} <@ ARRAY['development','testing','integration','production']::text[]`,
    ),
    check(
      "project_blockers_resolved_iff",
      sql`(${table.resolvedAt} IS NOT NULL) = (${table.status} IN ('resolved','not_applicable'))`,
    ),
    check(
      "project_blockers_lengths",
      sql`length(${table.title}) BETWEEN 1 AND 200
        AND length(${table.description}) <= 2000
        AND length(${table.affected}) <= 500
        AND length(${table.missing}) <= 1000
        AND length(${table.whyNeeded}) <= 1000
        AND length(${table.canContinue}) <= 1000
        AND length(${table.ownerAction}) <= 1000
        AND (${table.statusNote} IS NULL OR length(${table.statusNote}) <= 500)`,
    ),
  ],
);

/**
 * One call to a model, for cost and quota control. Tokens are what the provider
 * reported; a cost is stored only when a price was configured, never guessed.
 */
export const aiModelUsage = pgTable(
  "ai_model_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentKey: text("agent_key"),
    purpose: text("purpose").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    estimatedCostMicroUsd: bigint("estimated_cost_micro_usd", {
      mode: "number",
    }),
    outcome: text("outcome").notNull(),
    latencyMs: integer("latency_ms").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ai_model_usage_created_idx").on(table.createdAt),
    index("ai_model_usage_agent_idx").on(table.agentKey, table.createdAt),
    check(
      "ai_model_usage_outcome",
      sql`${table.outcome} IN ('ok','rate_limited','timeout','rejected','bad_response','unavailable','over_budget','invalid_output')`,
    ),
    check(
      "ai_model_usage_tokens",
      sql`(${table.inputTokens} IS NULL) = (${table.outputTokens} IS NULL)
        AND (${table.inputTokens} IS NULL OR (${table.inputTokens} >= 0 AND ${table.outputTokens} >= 0))
        AND (${table.estimatedCostMicroUsd} IS NULL OR ${table.estimatedCostMicroUsd} >= 0)`,
    ),
    check(
      "ai_model_usage_purpose",
      sql`length(${table.purpose}) BETWEEN 1 AND 120`,
    ),
  ],
);
