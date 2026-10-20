CREATE TYPE "public"."ai_agent_control_state" AS ENUM('active', 'pause_requested', 'paused');--> statement-breakpoint
CREATE TYPE "public"."ai_agent_event_type" AS ENUM('task.created', 'task.started', 'task.progress', 'tool.requested', 'tool.executed', 'approval.requested', 'approval.decided', 'task.succeeded', 'task.failed', 'task.retried', 'task.cancel_requested', 'task.cancelled', 'agent.connected', 'agent.config_changed', 'agent.pause_requested', 'agent.paused', 'agent.resumed', 'agent.disabled', 'agent.enabled');--> statement-breakpoint
CREATE TYPE "public"."ai_agent_implementation_status" AS ENUM('planned', 'in_development', 'implemented', 'connected', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."ai_approval_status" AS ENUM('pending', 'approved', 'rejected', 'cancelled', 'consumed');--> statement-breakpoint
CREATE TYPE "public"."ai_event_outcome" AS ENUM('success', 'failure');--> statement-breakpoint
CREATE TYPE "public"."ai_execution_status" AS ENUM('queued', 'running', 'waiting_approval', 'succeeded', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."ai_trigger_kind" AS ENUM('manual', 'schedule', 'event', 'api');--> statement-breakpoint
CREATE TYPE "public"."ai_waiting_on" AS ENUM('tool', 'service', 'approval');--> statement-breakpoint
CREATE TABLE "ai_agent_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"execution_id" uuid NOT NULL,
	"action_key" text NOT NULL,
	"description" text NOT NULL,
	"payload_summary" text,
	"status" "ai_approval_status" DEFAULT 'pending' NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"decided_by_user_id" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"consumed_at" timestamp with time zone,
	"outcome" "ai_event_outcome",
	CONSTRAINT "ai_agent_approvals_pending_undecided" CHECK ("ai_agent_approvals"."status" <> 'pending' OR ("ai_agent_approvals"."decided_at" IS NULL AND "ai_agent_approvals"."decided_by_user_id" IS NULL)),
	CONSTRAINT "ai_agent_approvals_decision_attributed" CHECK ("ai_agent_approvals"."status" NOT IN ('approved','rejected','consumed')
        OR ("ai_agent_approvals"."decided_at" IS NOT NULL AND "ai_agent_approvals"."decided_by_user_id" IS NOT NULL)),
	CONSTRAINT "ai_agent_approvals_consumed_iff" CHECK (("ai_agent_approvals"."status" = 'consumed') = ("ai_agent_approvals"."consumed_at" IS NOT NULL)
        AND ("ai_agent_approvals"."outcome" IS NULL OR "ai_agent_approvals"."status" = 'consumed')),
	CONSTRAINT "ai_agent_approvals_expiry_after_request" CHECK ("ai_agent_approvals"."expires_at" > "ai_agent_approvals"."requested_at")
);
--> statement-breakpoint
CREATE TABLE "ai_agent_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "ai_agent_events_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"agent_id" uuid NOT NULL,
	"execution_id" uuid,
	"type" "ai_agent_event_type" NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_user_id" uuid,
	"tool_key" text,
	"integration" text,
	"outcome" "ai_event_outcome",
	"summary" text,
	"data" jsonb,
	CONSTRAINT "ai_agent_events_tool_has_key" CHECK ("ai_agent_events"."type" NOT IN ('tool.requested','tool.executed') OR "ai_agent_events"."tool_key" IS NOT NULL),
	CONSTRAINT "ai_agent_events_executed_has_outcome" CHECK ("ai_agent_events"."type" <> 'tool.executed' OR "ai_agent_events"."outcome" IS NOT NULL),
	CONSTRAINT "ai_agent_events_task_has_execution" CHECK ("ai_agent_events"."type"::text LIKE 'agent.%' OR "ai_agent_events"."execution_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "ai_agent_executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"task_id" text,
	"trigger_kind" "ai_trigger_kind" DEFAULT 'manual' NOT NULL,
	"trigger_ref" text,
	"status" "ai_execution_status" DEFAULT 'queued' NOT NULL,
	"task_description" text NOT NULL,
	"intended_outcome" text,
	"current_step" text,
	"next_step" text,
	"last_action" text,
	"progress_current" integer,
	"progress_total" integer,
	"waiting_on" "ai_waiting_on",
	"waiting_detail" text,
	"error_summary" text,
	"attempt" integer DEFAULT 1 NOT NULL,
	"retry_of_execution_id" uuid,
	"input_summary" text,
	"output_summary" text,
	"cancel_requested_at" timestamp with time zone,
	"cancel_requested_by_user_id" uuid,
	"input_tokens" integer,
	"output_tokens" integer,
	"estimated_cost_micro_usd" bigint,
	"usage_source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"last_event_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_agent_executions_finished_iff_terminal" CHECK (("ai_agent_executions"."finished_at" IS NOT NULL) = ("ai_agent_executions"."status" IN ('succeeded','failed','cancelled'))),
	CONSTRAINT "ai_agent_executions_started_when_running" CHECK ("ai_agent_executions"."status" IN ('queued','failed','cancelled') OR "ai_agent_executions"."started_at" IS NOT NULL),
	CONSTRAINT "ai_agent_executions_progress_both_or_neither" CHECK (("ai_agent_executions"."progress_current" IS NULL) = ("ai_agent_executions"."progress_total" IS NULL)
        AND ("ai_agent_executions"."progress_current" IS NULL
          OR ("ai_agent_executions"."progress_current" >= 0 AND "ai_agent_executions"."progress_total" > 0
              AND "ai_agent_executions"."progress_current" <= "ai_agent_executions"."progress_total"))),
	CONSTRAINT "ai_agent_executions_waiting_consistent" CHECK (("ai_agent_executions"."waiting_on" IS NULL OR "ai_agent_executions"."status" IN ('running','waiting_approval'))
        AND ("ai_agent_executions"."status" <> 'waiting_approval' OR "ai_agent_executions"."waiting_on" = 'approval')),
	CONSTRAINT "ai_agent_executions_failed_has_error" CHECK ("ai_agent_executions"."status" <> 'failed' OR "ai_agent_executions"."error_summary" IS NOT NULL),
	CONSTRAINT "ai_agent_executions_retry_consistent" CHECK ("ai_agent_executions"."attempt" >= 1 AND ("ai_agent_executions"."retry_of_execution_id" IS NULL) = ("ai_agent_executions"."attempt" = 1)),
	CONSTRAINT "ai_agent_executions_usage_valid" CHECK (("ai_agent_executions"."input_tokens" IS NULL) = ("ai_agent_executions"."output_tokens" IS NULL)
        AND ("ai_agent_executions"."input_tokens" IS NULL OR ("ai_agent_executions"."input_tokens" >= 0 AND "ai_agent_executions"."output_tokens" >= 0))
        AND ("ai_agent_executions"."estimated_cost_micro_usd" IS NULL
          OR ("ai_agent_executions"."estimated_cost_micro_usd" >= 0 AND "ai_agent_executions"."input_tokens" IS NOT NULL)))
);
--> statement-breakpoint
CREATE TABLE "ai_agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"purpose_en" text NOT NULL,
	"purpose_ar" text NOT NULL,
	"responsibilities_en" text[] DEFAULT '{}'::text[] NOT NULL,
	"responsibilities_ar" text[] DEFAULT '{}'::text[] NOT NULL,
	"implementation_status" "ai_agent_implementation_status" DEFAULT 'planned' NOT NULL,
	"previous_implementation_status" "ai_agent_implementation_status",
	"control_state" "ai_agent_control_state" DEFAULT 'active' NOT NULL,
	"permitted_tools" text[] DEFAULT '{}'::text[] NOT NULL,
	"integrations" text[] DEFAULT '{}'::text[] NOT NULL,
	"approval_actions" text[] DEFAULT '{}'::text[] NOT NULL,
	"runtime_label" text,
	"connected_at" timestamp with time zone,
	"pause_requested_at" timestamp with time zone,
	"paused_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_agents_key_unique" UNIQUE("key"),
	CONSTRAINT "ai_agents_key_format" CHECK ("ai_agents"."key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length("ai_agents"."key") <= 64),
	CONSTRAINT "ai_agents_disabled_consistent" CHECK (("ai_agents"."implementation_status" = 'disabled') = ("ai_agents"."disabled_at" IS NOT NULL)
        AND ("ai_agents"."implementation_status" = 'disabled') = ("ai_agents"."previous_implementation_status" IS NOT NULL)
        AND "ai_agents"."previous_implementation_status" IS DISTINCT FROM 'disabled'),
	CONSTRAINT "ai_agents_pause_consistent" CHECK (("ai_agents"."control_state" = 'paused') = ("ai_agents"."paused_at" IS NOT NULL)
        AND ("ai_agents"."control_state" <> 'pause_requested' OR "ai_agents"."pause_requested_at" IS NOT NULL)),
	CONSTRAINT "ai_agents_connected_has_runtime" CHECK ("ai_agents"."implementation_status" <> 'connected' OR "ai_agents"."connected_at" IS NOT NULL),
	CONSTRAINT "ai_agents_lists_bounded" CHECK (cardinality("ai_agents"."permitted_tools") <= 100
        AND cardinality("ai_agents"."integrations") <= 100
        AND cardinality("ai_agents"."approval_actions") <= 100)
);
--> statement-breakpoint
ALTER TABLE "ai_agent_approvals" ADD CONSTRAINT "ai_agent_approvals_agent_id_ai_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_approvals" ADD CONSTRAINT "ai_agent_approvals_execution_id_ai_agent_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."ai_agent_executions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_approvals" ADD CONSTRAINT "ai_agent_approvals_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_events" ADD CONSTRAINT "ai_agent_events_agent_id_ai_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_events" ADD CONSTRAINT "ai_agent_events_execution_id_ai_agent_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."ai_agent_executions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_events" ADD CONSTRAINT "ai_agent_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_executions" ADD CONSTRAINT "ai_agent_executions_agent_id_ai_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_executions" ADD CONSTRAINT "ai_agent_executions_cancel_requested_by_user_id_users_id_fk" FOREIGN KEY ("cancel_requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_executions" ADD CONSTRAINT "ai_agent_executions_retry_of_fk" FOREIGN KEY ("retry_of_execution_id") REFERENCES "public"."ai_agent_executions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_agent_approvals_queue_idx" ON "ai_agent_approvals" USING btree ("status","requested_at");--> statement-breakpoint
CREATE INDEX "ai_agent_approvals_execution_idx" ON "ai_agent_approvals" USING btree ("execution_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_approvals_one_open_uidx" ON "ai_agent_approvals" USING btree ("execution_id","action_key") WHERE "ai_agent_approvals"."status" IN ('pending','approved');--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_events_seq_uidx" ON "ai_agent_events" USING btree ("seq");--> statement-breakpoint
CREATE INDEX "ai_agent_events_execution_idx" ON "ai_agent_events" USING btree ("execution_id","seq");--> statement-breakpoint
CREATE INDEX "ai_agent_events_agent_idx" ON "ai_agent_events" USING btree ("agent_id","seq");--> statement-breakpoint
CREATE INDEX "ai_agent_events_type_idx" ON "ai_agent_events" USING btree ("type","seq");--> statement-breakpoint
CREATE INDEX "ai_agent_events_occurred_idx" ON "ai_agent_events" USING btree ("occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_executions_task_attempt_uidx" ON "ai_agent_executions" USING btree ("agent_id","task_id","attempt");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_executions_retry_of_uidx" ON "ai_agent_executions" USING btree ("retry_of_execution_id") WHERE "ai_agent_executions"."retry_of_execution_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ai_agent_executions_agent_created_idx" ON "ai_agent_executions" USING btree ("agent_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_agent_executions_status_idx" ON "ai_agent_executions" USING btree ("status","created_at");-- The activity log is append-only (D-0036). Not expressible in the Drizzle schema,
-- so it is written here by hand, before this migration is first committed.
--
-- Refused: every UPDATE and DELETE, and TRUNCATE. Two narrow exceptions:
--  1. An UPDATE that changes ONLY actor_user_id to NULL: what ON DELETE SET NULL
--     does when a user account is erased (PDPL), so an erasure is not blocked.
--  2. A transaction that has run SET LOCAL bk.allow_event_purge = 'on': a future
--     retention job, which must say so out loud. Off by default.
CREATE FUNCTION "ai_agent_events_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.actor_user_id IS NULL
     AND (to_jsonb(NEW) - 'actor_user_id') = (to_jsonb(OLD) - 'actor_user_id') THEN
    RETURN NEW;
  END IF;
  IF current_setting('bk.allow_event_purge', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'ai_agent_events is append-only (% refused)', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "ai_agent_events_append_only"
  BEFORE UPDATE OR DELETE ON "ai_agent_events"
  FOR EACH ROW EXECUTE FUNCTION "ai_agent_events_append_only"();
--> statement-breakpoint
CREATE FUNCTION "ai_agent_events_no_truncate"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('bk.allow_event_purge', true) = 'on' THEN RETURN NULL; END IF;
  RAISE EXCEPTION 'ai_agent_events is append-only (TRUNCATE refused)'
    USING ERRCODE = 'restrict_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "ai_agent_events_no_truncate"
  BEFORE TRUNCATE ON "ai_agent_events"
  FOR EACH STATEMENT EXECUTE FUNCTION "ai_agent_events_no_truncate"();
