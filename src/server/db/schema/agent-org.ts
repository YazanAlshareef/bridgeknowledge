import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  aiAgentApprovals,
  aiAgentExecutions,
  aiAgentTasks,
  aiAgents,
} from "./ai-agents";
import {
  aiCiStatusEnum,
  aiCodeChangeKindEnum,
  aiCodeChangeSourceEnum,
  aiContactChannelEnum,
  aiContactRecipientKindEnum,
  aiContactStatusEnum,
  aiDecisionKindEnum,
} from "./enums";

/**
 * What an agent decided, and why (D-0051). APPEND-ONLY: a trigger refuses
 * UPDATE and DELETE.
 *
 * This is the "thoughts" the owner can see, and it is deliberately NOT raw
 * reasoning. It is a short summary, the options weighed, the choice and a
 * bounded rationale, redacted before it is written. Raw chain-of-thought is
 * never stored.
 */
export const aiAgentDecisions = pgTable(
  "ai_agent_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => aiAgentTasks.id, { onDelete: "restrict" }),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => aiAgents.id, { onDelete: "restrict" }),
    executionId: uuid("execution_id").references(() => aiAgentExecutions.id, {
      onDelete: "restrict",
    }),
    kind: aiDecisionKindEnum("kind").notNull(),
    summary: text("summary").notNull(),
    /** A bounded JSON array of `{ label, whyNot }`. */
    options: jsonb("options")
      .notNull()
      .default(sql`'[]'::jsonb`),
    chosen: text("chosen"),
    rationale: text("rationale"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ai_agent_decisions_task_idx").on(table.taskId, table.createdAt),
    index("ai_agent_decisions_agent_idx").on(table.agentId, table.createdAt),
    check(
      "ai_agent_decisions_text_bounded",
      sql`length(${table.summary}) BETWEEN 1 AND 300
        AND (${table.chosen} IS NULL OR length(${table.chosen}) <= 300)
        AND (${table.rationale} IS NULL OR length(${table.rationale}) <= 1500)`,
    ),
    check(
      "ai_agent_decisions_options_bounded",
      sql`jsonb_typeof(${table.options}) = 'array' AND jsonb_array_length(${table.options}) <= 5`,
    ),
    // A decision names what was chosen.
    check(
      "ai_agent_decisions_decision_has_choice",
      sql`${table.kind} <> 'decision' OR ${table.chosen} IS NOT NULL`,
    ),
  ],
);

/**
 * Who an agent contacted, or drafted a message to (D-0051).
 *
 * `sent` is a claim about the outside world, so the database only allows it
 * with the evidence: a consumed approval, the provider, that provider's message
 * id and a time. Everything else is shown as NOT sent. The recipient is an
 * opaque reference (`user:<uuid>`), never an address or a number.
 */
export const aiAgentContacts = pgTable(
  "ai_agent_contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => aiAgentTasks.id, { onDelete: "restrict" }),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => aiAgents.id, { onDelete: "restrict" }),
    executionId: uuid("execution_id").references(() => aiAgentExecutions.id, {
      onDelete: "restrict",
    }),
    channel: aiContactChannelEnum("channel").notNull(),
    recipientKind: aiContactRecipientKindEnum("recipient_kind").notNull(),
    recipientRef: text("recipient_ref").notNull(),
    subject: text("subject"),
    /** A short redacted summary of what the message says, not the message. */
    bodySummary: text("body_summary").notNull(),
    status: aiContactStatusEnum("status").notNull().default("drafted"),
    approvalId: uuid("approval_id").references(() => aiAgentApprovals.id, {
      onDelete: "restrict",
    }),
    provider: text("provider"),
    providerMessageId: text("provider_message_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ai_agent_contacts_task_idx").on(table.taskId, table.createdAt),
    index("ai_agent_contacts_agent_idx").on(table.agentId, table.createdAt),
    index("ai_agent_contacts_status_idx").on(table.status, table.createdAt),
    uniqueIndex("ai_agent_contacts_provider_message_uidx")
      .on(table.provider, table.providerMessageId)
      .where(sql`${table.providerMessageId} IS NOT NULL`),
    check(
      "ai_agent_contacts_recipient_is_reference",
      sql`${table.recipientRef} ~* '^(user|school|application|partner):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'`,
    ),
    check(
      "ai_agent_contacts_text_bounded",
      sql`length(${table.bodySummary}) BETWEEN 1 AND 500
        AND (${table.subject} IS NULL OR length(${table.subject}) <= 200)
        AND (${table.failureReason} IS NULL OR length(${table.failureReason}) <= 300)`,
    ),
    // "Sent" needs all of: a time, an approval, the provider and its message id.
    check(
      "ai_agent_contacts_sent_has_evidence",
      sql`(${table.status} = 'sent') = (${table.sentAt} IS NOT NULL)
        AND (${table.status} <> 'sent'
          OR (${table.approvalId} IS NOT NULL
              AND ${table.provider} IS NOT NULL
              AND ${table.providerMessageId} IS NOT NULL))`,
    ),
    // A provider message id only exists for a send.
    check(
      "ai_agent_contacts_message_id_only_when_sent",
      sql`${table.providerMessageId} IS NULL OR ${table.status} = 'sent'`,
    ),
    check(
      "ai_agent_contacts_failed_has_reason",
      sql`${table.status} <> 'failed' OR ${table.failureReason} IS NOT NULL`,
    ),
  ],
);

/**
 * A commit or pull request an Engineering agent made (D-0051).
 *
 * `reported` is the agent's own word. Only a row read from GitHub is
 * `github`, and it carries when it was read: with no GitHub access nothing can
 * be verified, and the screen says so. The database refuses a change recorded
 * on `main` or `master`: an agent works on its own branch and never merges.
 */
export const aiAgentCodeChanges = pgTable(
  "ai_agent_code_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => aiAgents.id, { onDelete: "restrict" }),
    taskId: uuid("task_id").references(() => aiAgentTasks.id, {
      onDelete: "restrict",
    }),
    kind: aiCodeChangeKindEnum("kind").notNull(),
    /** `owner/name`. */
    repo: text("repo").notNull(),
    branch: text("branch").notNull(),
    sha: text("sha"),
    prNumber: integer("pr_number"),
    title: text("title").notNull(),
    url: text("url"),
    ciStatus: aiCiStatusEnum("ci_status").notNull().default("unknown"),
    source: aiCodeChangeSourceEnum("source").notNull().default("reported"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    recordedAt: timestamp("recorded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("ai_agent_code_changes_commit_uidx")
      .on(table.repo, table.sha)
      .where(sql`${table.kind} = 'commit'`),
    uniqueIndex("ai_agent_code_changes_pr_uidx")
      .on(table.repo, table.prNumber)
      .where(sql`${table.kind} = 'pull_request'`),
    index("ai_agent_code_changes_agent_idx").on(
      table.agentId,
      table.recordedAt,
    ),
    index("ai_agent_code_changes_task_idx").on(table.taskId),
    check(
      "ai_agent_code_changes_repo_format",
      sql`${table.repo} ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'`,
    ),
    check(
      "ai_agent_code_changes_kind_fields",
      sql`((${table.kind} = 'commit') = (${table.sha} IS NOT NULL))
        AND ((${table.kind} = 'pull_request') = (${table.prNumber} IS NOT NULL))
        AND (${table.sha} IS NULL OR ${table.sha} ~ '^[0-9a-f]{40}$')
        AND (${table.prNumber} IS NULL OR ${table.prNumber} > 0)`,
    ),
    // Never on a protected branch (D-0051): an agent does not merge.
    check(
      "ai_agent_code_changes_not_protected_branch",
      sql`lower(regexp_replace(btrim(${table.branch}), '^refs/heads/', '')) NOT IN ('main','master')`,
    ),
    check(
      "ai_agent_code_changes_title_bounded",
      sql`length(${table.title}) BETWEEN 1 AND 200`,
    ),
    check(
      "ai_agent_code_changes_url_https",
      sql`${table.url} IS NULL OR ${table.url} ~ '^https://'`,
    ),
    // Verified means it was read from GitHub, at a time.
    check(
      "ai_agent_code_changes_verified_iff_github",
      sql`(${table.source} = 'github') = (${table.verifiedAt} IS NOT NULL)`,
    ),
  ],
);
