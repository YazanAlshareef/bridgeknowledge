CREATE TABLE "ai_agent_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_key" text,
	"kind" text NOT NULL,
	"severity" text DEFAULT 'low' NOT NULL,
	"title" text NOT NULL,
	"detail" text NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"dedupe_key" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"occurrences" integer DEFAULT 1 NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by_user_id" uuid,
	CONSTRAINT "ai_agent_findings_severity" CHECK ("ai_agent_findings"."severity" IN ('info','low','medium','high')),
	CONSTRAINT "ai_agent_findings_status" CHECK ("ai_agent_findings"."status" IN ('open','acknowledged','resolved','dismissed')),
	CONSTRAINT "ai_agent_findings_resolved_iff" CHECK (("ai_agent_findings"."resolved_at" IS NOT NULL) = ("ai_agent_findings"."status" IN ('resolved','dismissed'))),
	CONSTRAINT "ai_agent_findings_lengths" CHECK (length("ai_agent_findings"."title") BETWEEN 1 AND 200
        AND length("ai_agent_findings"."detail") BETWEEN 1 AND 1000
        AND length("ai_agent_findings"."dedupe_key") BETWEEN 1 AND 200
        AND octet_length("ai_agent_findings"."evidence"::text) <= 8000)
);
--> statement-breakpoint
CREATE TABLE "ai_agent_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_key" text,
	"kind" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"priority" integer DEFAULT 100 NOT NULL,
	"run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"timeout_seconds" integer DEFAULT 60 NOT NULL,
	"dedupe_key" text,
	"schedule_slot" text,
	"locked_by" text,
	"locked_until" timestamp with time zone,
	"heartbeat_at" timestamp with time zone,
	"execution_id" uuid,
	"created_by_user_id" uuid,
	"cancel_requested_at" timestamp with time zone,
	"last_error" text,
	"result_summary" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_agent_jobs_status_valid" CHECK ("ai_agent_jobs"."status" IN ('queued','running','succeeded','failed','cancelled')),
	CONSTRAINT "ai_agent_jobs_kind_format" CHECK ("ai_agent_jobs"."kind" ~ '^[a-z0-9]+([._-][a-z0-9]+)*$' AND length("ai_agent_jobs"."kind") <= 120),
	CONSTRAINT "ai_agent_jobs_limits" CHECK ("ai_agent_jobs"."max_attempts" BETWEEN 1 AND 10
        AND "ai_agent_jobs"."attempts" BETWEEN 0 AND "ai_agent_jobs"."max_attempts"
        AND "ai_agent_jobs"."timeout_seconds" BETWEEN 5 AND 900
        AND octet_length("ai_agent_jobs"."payload"::text) <= 8000),
	CONSTRAINT "ai_agent_jobs_running_has_lease" CHECK (("ai_agent_jobs"."status" = 'running') = ("ai_agent_jobs"."locked_by" IS NOT NULL AND "ai_agent_jobs"."locked_until" IS NOT NULL)),
	CONSTRAINT "ai_agent_jobs_finished_iff_terminal" CHECK (("ai_agent_jobs"."finished_at" IS NOT NULL) = ("ai_agent_jobs"."status" IN ('succeeded','failed','cancelled'))),
	CONSTRAINT "ai_agent_jobs_failed_has_error" CHECK ("ai_agent_jobs"."status" <> 'failed' OR "ai_agent_jobs"."last_error" IS NOT NULL),
	CONSTRAINT "ai_agent_jobs_text_lengths" CHECK (("ai_agent_jobs"."last_error" IS NULL OR length("ai_agent_jobs"."last_error") <= 1000)
        AND ("ai_agent_jobs"."result_summary" IS NULL OR length("ai_agent_jobs"."result_summary") <= 500)
        AND ("ai_agent_jobs"."dedupe_key" IS NULL OR length("ai_agent_jobs"."dedupe_key") <= 200))
);
--> statement-breakpoint
CREATE TABLE "ai_agent_schedules" (
	"key" text PRIMARY KEY NOT NULL,
	"agent_key" text,
	"kind" text NOT NULL,
	"description" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"interval_seconds" integer NOT NULL,
	"timeout_seconds" integer DEFAULT 60 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"next_run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_enqueued_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_agent_schedules_key_format" CHECK ("ai_agent_schedules"."key" ~ '^[a-z0-9]+([._-][a-z0-9]+)*$' AND length("ai_agent_schedules"."key") <= 120),
	CONSTRAINT "ai_agent_schedules_interval" CHECK ("ai_agent_schedules"."interval_seconds" BETWEEN 60 AND 2592000
        AND "ai_agent_schedules"."timeout_seconds" BETWEEN 5 AND 900
        AND "ai_agent_schedules"."max_attempts" BETWEEN 1 AND 10),
	CONSTRAINT "ai_agent_schedules_payload_size" CHECK (octet_length("ai_agent_schedules"."payload"::text) <= 8000)
);
--> statement-breakpoint
CREATE TABLE "ai_model_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_key" text,
	"purpose" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"estimated_cost_micro_usd" bigint,
	"outcome" text NOT NULL,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_model_usage_outcome" CHECK ("ai_model_usage"."outcome" IN ('ok','rate_limited','timeout','rejected','bad_response','unavailable','over_budget','invalid_output')),
	CONSTRAINT "ai_model_usage_tokens" CHECK (("ai_model_usage"."input_tokens" IS NULL) = ("ai_model_usage"."output_tokens" IS NULL)
        AND ("ai_model_usage"."input_tokens" IS NULL OR ("ai_model_usage"."input_tokens" >= 0 AND "ai_model_usage"."output_tokens" >= 0))
        AND ("ai_model_usage"."estimated_cost_micro_usd" IS NULL OR "ai_model_usage"."estimated_cost_micro_usd" >= 0)),
	CONSTRAINT "ai_model_usage_purpose" CHECK (length("ai_model_usage"."purpose") BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE TABLE "ai_runtime_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"paused_at" timestamp with time zone,
	"paused_by_user_id" uuid,
	"pause_reason" text,
	"max_concurrent_jobs" integer DEFAULT 2 NOT NULL,
	"max_concurrent_per_agent" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_runtime_settings_singleton" CHECK ("ai_runtime_settings"."id" = 1),
	CONSTRAINT "ai_runtime_settings_caps" CHECK ("ai_runtime_settings"."max_concurrent_jobs" BETWEEN 1 AND 10
        AND "ai_runtime_settings"."max_concurrent_per_agent" BETWEEN 1 AND 5),
	CONSTRAINT "ai_runtime_settings_pause_consistent" CHECK ("ai_runtime_settings"."paused" = ("ai_runtime_settings"."paused_at" IS NOT NULL)),
	CONSTRAINT "ai_runtime_settings_reason_length" CHECK ("ai_runtime_settings"."pause_reason" IS NULL OR length("ai_runtime_settings"."pause_reason") <= 300)
);
--> statement-breakpoint
CREATE TABLE "ai_worker_heartbeats" (
	"worker" text PRIMARY KEY NOT NULL,
	"last_tick_at" timestamp with time zone NOT NULL,
	"last_tick_ms" integer DEFAULT 0 NOT NULL,
	"last_jobs_run" integer DEFAULT 0 NOT NULL,
	"last_jobs_failed" integer DEFAULT 0 NOT NULL,
	"last_recovered" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"ticks" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_worker_heartbeats_error_length" CHECK ("ai_worker_heartbeats"."last_error" IS NULL OR length("ai_worker_heartbeats"."last_error") <= 500)
);
--> statement-breakpoint
CREATE TABLE "project_blockers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"affected" text NOT NULL,
	"missing" text NOT NULL,
	"why_needed" text NOT NULL,
	"can_continue" text NOT NULL,
	"proposed_resolution" text,
	"blocks" text[] DEFAULT '{}'::text[] NOT NULL,
	"owner_action" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"status_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"updated_by_user_id" uuid,
	CONSTRAINT "project_blockers_key_unique" UNIQUE("key"),
	CONSTRAINT "project_blockers_key_format" CHECK ("project_blockers"."key" ~ '^BLK-[0-9]{3,4}$'),
	CONSTRAINT "project_blockers_category" CHECK ("project_blockers"."category" IN ('credential','integration','legal','business','data','infrastructure','decision')),
	CONSTRAINT "project_blockers_status" CHECK ("project_blockers"."status" IN ('open','workaround_available','waiting_for_owner','waiting_for_provider','resolved','not_applicable')),
	CONSTRAINT "project_blockers_blocks" CHECK ("project_blockers"."blocks" <@ ARRAY['development','testing','integration','production']::text[]),
	CONSTRAINT "project_blockers_resolved_iff" CHECK (("project_blockers"."resolved_at" IS NOT NULL) = ("project_blockers"."status" IN ('resolved','not_applicable'))),
	CONSTRAINT "project_blockers_lengths" CHECK (length("project_blockers"."title") BETWEEN 1 AND 200
        AND length("project_blockers"."description") <= 2000
        AND length("project_blockers"."affected") <= 500
        AND length("project_blockers"."missing") <= 1000
        AND length("project_blockers"."why_needed") <= 1000
        AND length("project_blockers"."can_continue") <= 1000
        AND length("project_blockers"."owner_action") <= 1000
        AND ("project_blockers"."status_note" IS NULL OR length("project_blockers"."status_note") <= 500))
);
--> statement-breakpoint
ALTER TABLE "ai_agent_findings" ADD CONSTRAINT "ai_agent_findings_agent_key_ai_agents_key_fk" FOREIGN KEY ("agent_key") REFERENCES "public"."ai_agents"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_findings" ADD CONSTRAINT "ai_agent_findings_resolved_by_user_id_users_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_jobs" ADD CONSTRAINT "ai_agent_jobs_agent_key_ai_agents_key_fk" FOREIGN KEY ("agent_key") REFERENCES "public"."ai_agents"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_jobs" ADD CONSTRAINT "ai_agent_jobs_execution_id_ai_agent_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."ai_agent_executions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_jobs" ADD CONSTRAINT "ai_agent_jobs_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_schedules" ADD CONSTRAINT "ai_agent_schedules_agent_key_ai_agents_key_fk" FOREIGN KEY ("agent_key") REFERENCES "public"."ai_agents"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_runtime_settings" ADD CONSTRAINT "ai_runtime_settings_paused_by_user_id_users_id_fk" FOREIGN KEY ("paused_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_blockers" ADD CONSTRAINT "project_blockers_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_findings_dedupe_uidx" ON "ai_agent_findings" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "ai_agent_findings_open_idx" ON "ai_agent_findings" USING btree ("status","severity");--> statement-breakpoint
CREATE INDEX "ai_agent_jobs_claim_idx" ON "ai_agent_jobs" USING btree ("status","priority","run_at");--> statement-breakpoint
CREATE INDEX "ai_agent_jobs_agent_idx" ON "ai_agent_jobs" USING btree ("agent_key","status");--> statement-breakpoint
CREATE INDEX "ai_agent_jobs_created_idx" ON "ai_agent_jobs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_jobs_dedupe_active_uidx" ON "ai_agent_jobs" USING btree ("dedupe_key") WHERE "ai_agent_jobs"."dedupe_key" IS NOT NULL AND "ai_agent_jobs"."status" IN ('queued','running');--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_jobs_schedule_slot_uidx" ON "ai_agent_jobs" USING btree ("schedule_slot") WHERE "ai_agent_jobs"."schedule_slot" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ai_model_usage_created_idx" ON "ai_model_usage" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ai_model_usage_agent_idx" ON "ai_model_usage" USING btree ("agent_key","created_at");--> statement-breakpoint
CREATE INDEX "project_blockers_status_idx" ON "project_blockers" USING btree ("status","category");
--> statement-breakpoint
-- The one settings row. The runtime reads it; nothing inserts a second (id = 1 check).
INSERT INTO "ai_runtime_settings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
