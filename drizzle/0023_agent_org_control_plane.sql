CREATE TYPE "public"."ai_agent_department" AS ENUM('ceo', 'marketing', 'sales', 'rnd', 'finance', 'operations', 'engineering');--> statement-breakpoint
CREATE TYPE "public"."ai_agent_tier" AS ENUM('executive', 'lead', 'task');--> statement-breakpoint
CREATE TYPE "public"."ai_ci_status" AS ENUM('unknown', 'pending', 'passing', 'failing');--> statement-breakpoint
CREATE TYPE "public"."ai_code_change_kind" AS ENUM('commit', 'pull_request');--> statement-breakpoint
CREATE TYPE "public"."ai_code_change_source" AS ENUM('reported', 'github');--> statement-breakpoint
CREATE TYPE "public"."ai_contact_channel" AS ENUM('email', 'whatsapp', 'sms', 'portal_message', 'phone');--> statement-breakpoint
CREATE TYPE "public"."ai_contact_recipient_kind" AS ENUM('student', 'parent', 'school', 'staff', 'partner', 'other');--> statement-breakpoint
CREATE TYPE "public"."ai_contact_status" AS ENUM('drafted', 'awaiting_approval', 'approved', 'sent', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."ai_decision_kind" AS ENUM('plan', 'decision', 'escalation', 'handoff');--> statement-breakpoint
CREATE TYPE "public"."ai_task_status" AS ENUM('queued', 'running', 'waiting_approval', 'done', 'failed', 'cancelled');--> statement-breakpoint
ALTER TYPE "public"."ai_agent_event_type" ADD VALUE 'org.task_created';--> statement-breakpoint
ALTER TYPE "public"."ai_agent_event_type" ADD VALUE 'org.task_assigned';--> statement-breakpoint
ALTER TYPE "public"."ai_agent_event_type" ADD VALUE 'org.task_status';--> statement-breakpoint
ALTER TYPE "public"."ai_agent_event_type" ADD VALUE 'org.decision_recorded';--> statement-breakpoint
ALTER TYPE "public"."ai_agent_event_type" ADD VALUE 'org.contact_drafted';--> statement-breakpoint
ALTER TYPE "public"."ai_agent_event_type" ADD VALUE 'org.contact_status';--> statement-breakpoint
ALTER TYPE "public"."ai_agent_event_type" ADD VALUE 'org.code_change_recorded';--> statement-breakpoint
CREATE TABLE "ai_agent_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"parent_task_id" uuid,
	"depth" smallint DEFAULT 0 NOT NULL,
	"title" text NOT NULL,
	"goal" text,
	"plan" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"assignee_agent_id" uuid NOT NULL,
	"created_by_agent_id" uuid,
	"created_by_user_id" uuid,
	"status" "ai_task_status" DEFAULT 'queued' NOT NULL,
	"priority" smallint DEFAULT 3 NOT NULL,
	"due_at" timestamp with time zone,
	"execution_id" uuid,
	"result_summary" text,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_agent_tasks_reference_unique" UNIQUE("reference"),
	CONSTRAINT "ai_agent_tasks_reference_format" CHECK ("ai_agent_tasks"."reference" ~ '^TSK-[A-Z0-9]{8}$'),
	CONSTRAINT "ai_agent_tasks_text_bounded" CHECK (length("ai_agent_tasks"."title") BETWEEN 1 AND 160
        AND ("ai_agent_tasks"."goal" IS NULL OR length("ai_agent_tasks"."goal") <= 1000)
        AND ("ai_agent_tasks"."result_summary" IS NULL OR length("ai_agent_tasks"."result_summary") <= 1000)
        AND ("ai_agent_tasks"."failure_reason" IS NULL OR length("ai_agent_tasks"."failure_reason") <= 500)),
	CONSTRAINT "ai_agent_tasks_plan_bounded" CHECK (jsonb_typeof("ai_agent_tasks"."plan") = 'array' AND jsonb_array_length("ai_agent_tasks"."plan") <= 20),
	CONSTRAINT "ai_agent_tasks_priority_range" CHECK ("ai_agent_tasks"."priority" BETWEEN 1 AND 5),
	CONSTRAINT "ai_agent_tasks_depth_matches_parent" CHECK ("ai_agent_tasks"."depth" BETWEEN 0 AND 3 AND ("ai_agent_tasks"."parent_task_id" IS NULL) = ("ai_agent_tasks"."depth" = 0)),
	CONSTRAINT "ai_agent_tasks_creator_exclusive" CHECK (NOT ("ai_agent_tasks"."created_by_agent_id" IS NOT NULL AND "ai_agent_tasks"."created_by_user_id" IS NOT NULL)),
	CONSTRAINT "ai_agent_tasks_finished_iff_terminal" CHECK (("ai_agent_tasks"."finished_at" IS NOT NULL) = ("ai_agent_tasks"."status" IN ('done','failed','cancelled'))),
	CONSTRAINT "ai_agent_tasks_started_when_working" CHECK ("ai_agent_tasks"."status" IN ('queued','failed','cancelled') OR "ai_agent_tasks"."started_at" IS NOT NULL),
	CONSTRAINT "ai_agent_tasks_failed_has_reason" CHECK ("ai_agent_tasks"."status" <> 'failed' OR "ai_agent_tasks"."failure_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "ai_agent_code_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"task_id" uuid,
	"kind" "ai_code_change_kind" NOT NULL,
	"repo" text NOT NULL,
	"branch" text NOT NULL,
	"sha" text,
	"pr_number" integer,
	"title" text NOT NULL,
	"url" text,
	"ci_status" "ai_ci_status" DEFAULT 'unknown' NOT NULL,
	"source" "ai_code_change_source" DEFAULT 'reported' NOT NULL,
	"verified_at" timestamp with time zone,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_agent_code_changes_repo_format" CHECK ("ai_agent_code_changes"."repo" ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'),
	CONSTRAINT "ai_agent_code_changes_kind_fields" CHECK ((("ai_agent_code_changes"."kind" = 'commit') = ("ai_agent_code_changes"."sha" IS NOT NULL))
        AND (("ai_agent_code_changes"."kind" = 'pull_request') = ("ai_agent_code_changes"."pr_number" IS NOT NULL))
        AND ("ai_agent_code_changes"."sha" IS NULL OR "ai_agent_code_changes"."sha" ~ '^[0-9a-f]{40}$')
        AND ("ai_agent_code_changes"."pr_number" IS NULL OR "ai_agent_code_changes"."pr_number" > 0)),
	CONSTRAINT "ai_agent_code_changes_not_protected_branch" CHECK (lower(regexp_replace(btrim("ai_agent_code_changes"."branch"), '^refs/heads/', '')) NOT IN ('main','master')),
	CONSTRAINT "ai_agent_code_changes_title_bounded" CHECK (length("ai_agent_code_changes"."title") BETWEEN 1 AND 200),
	CONSTRAINT "ai_agent_code_changes_url_https" CHECK ("ai_agent_code_changes"."url" IS NULL OR "ai_agent_code_changes"."url" ~ '^https://'),
	CONSTRAINT "ai_agent_code_changes_verified_iff_github" CHECK (("ai_agent_code_changes"."source" = 'github') = ("ai_agent_code_changes"."verified_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "ai_agent_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"execution_id" uuid,
	"channel" "ai_contact_channel" NOT NULL,
	"recipient_kind" "ai_contact_recipient_kind" NOT NULL,
	"recipient_ref" text NOT NULL,
	"subject" text,
	"body_summary" text NOT NULL,
	"status" "ai_contact_status" DEFAULT 'drafted' NOT NULL,
	"approval_id" uuid,
	"provider" text,
	"provider_message_id" text,
	"sent_at" timestamp with time zone,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_agent_contacts_recipient_is_reference" CHECK ("ai_agent_contacts"."recipient_ref" ~* '^(user|school|application|partner):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
	CONSTRAINT "ai_agent_contacts_text_bounded" CHECK (length("ai_agent_contacts"."body_summary") BETWEEN 1 AND 500
        AND ("ai_agent_contacts"."subject" IS NULL OR length("ai_agent_contacts"."subject") <= 200)
        AND ("ai_agent_contacts"."failure_reason" IS NULL OR length("ai_agent_contacts"."failure_reason") <= 300)),
	CONSTRAINT "ai_agent_contacts_sent_has_evidence" CHECK (("ai_agent_contacts"."status" = 'sent') = ("ai_agent_contacts"."sent_at" IS NOT NULL)
        AND ("ai_agent_contacts"."status" <> 'sent'
          OR ("ai_agent_contacts"."approval_id" IS NOT NULL
              AND "ai_agent_contacts"."provider" IS NOT NULL
              AND "ai_agent_contacts"."provider_message_id" IS NOT NULL))),
	CONSTRAINT "ai_agent_contacts_message_id_only_when_sent" CHECK ("ai_agent_contacts"."provider_message_id" IS NULL OR "ai_agent_contacts"."status" = 'sent'),
	CONSTRAINT "ai_agent_contacts_failed_has_reason" CHECK ("ai_agent_contacts"."status" <> 'failed' OR "ai_agent_contacts"."failure_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "ai_agent_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"execution_id" uuid,
	"kind" "ai_decision_kind" NOT NULL,
	"summary" text NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"chosen" text,
	"rationale" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_agent_decisions_text_bounded" CHECK (length("ai_agent_decisions"."summary") BETWEEN 1 AND 300
        AND ("ai_agent_decisions"."chosen" IS NULL OR length("ai_agent_decisions"."chosen") <= 300)
        AND ("ai_agent_decisions"."rationale" IS NULL OR length("ai_agent_decisions"."rationale") <= 1500)),
	CONSTRAINT "ai_agent_decisions_options_bounded" CHECK (jsonb_typeof("ai_agent_decisions"."options") = 'array' AND jsonb_array_length("ai_agent_decisions"."options") <= 5),
	CONSTRAINT "ai_agent_decisions_decision_has_choice" CHECK ("ai_agent_decisions"."kind" <> 'decision' OR "ai_agent_decisions"."chosen" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "ai_agent_events" DROP CONSTRAINT "ai_agent_events_task_has_execution";--> statement-breakpoint
ALTER TABLE "ai_agents" DROP CONSTRAINT "ai_agents_lists_bounded";--> statement-breakpoint
ALTER TABLE "ai_agent_events" ADD COLUMN "org_task_id" uuid;--> statement-breakpoint
ALTER TABLE "ai_agents" ADD COLUMN "prohibited_actions" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_agents" ADD COLUMN "tier" "ai_agent_tier" DEFAULT 'task' NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_agents" ADD COLUMN "department" "ai_agent_department";--> statement-breakpoint
ALTER TABLE "ai_agents" ADD COLUMN "parent_agent_id" uuid;--> statement-breakpoint
ALTER TABLE "ai_agent_tasks" ADD CONSTRAINT "ai_agent_tasks_assignee_agent_id_ai_agents_id_fk" FOREIGN KEY ("assignee_agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_tasks" ADD CONSTRAINT "ai_agent_tasks_created_by_agent_id_ai_agents_id_fk" FOREIGN KEY ("created_by_agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_tasks" ADD CONSTRAINT "ai_agent_tasks_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_tasks" ADD CONSTRAINT "ai_agent_tasks_execution_id_ai_agent_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."ai_agent_executions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_tasks" ADD CONSTRAINT "ai_agent_tasks_parent_fk" FOREIGN KEY ("parent_task_id") REFERENCES "public"."ai_agent_tasks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_code_changes" ADD CONSTRAINT "ai_agent_code_changes_agent_id_ai_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_code_changes" ADD CONSTRAINT "ai_agent_code_changes_task_id_ai_agent_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."ai_agent_tasks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_contacts" ADD CONSTRAINT "ai_agent_contacts_task_id_ai_agent_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."ai_agent_tasks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_contacts" ADD CONSTRAINT "ai_agent_contacts_agent_id_ai_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_contacts" ADD CONSTRAINT "ai_agent_contacts_execution_id_ai_agent_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."ai_agent_executions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_contacts" ADD CONSTRAINT "ai_agent_contacts_approval_id_ai_agent_approvals_id_fk" FOREIGN KEY ("approval_id") REFERENCES "public"."ai_agent_approvals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_decisions" ADD CONSTRAINT "ai_agent_decisions_task_id_ai_agent_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."ai_agent_tasks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_decisions" ADD CONSTRAINT "ai_agent_decisions_agent_id_ai_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_decisions" ADD CONSTRAINT "ai_agent_decisions_execution_id_ai_agent_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."ai_agent_executions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_agent_tasks_parent_idx" ON "ai_agent_tasks" USING btree ("parent_task_id");--> statement-breakpoint
CREATE INDEX "ai_agent_tasks_assignee_idx" ON "ai_agent_tasks" USING btree ("assignee_agent_id","status");--> statement-breakpoint
CREATE INDEX "ai_agent_tasks_status_idx" ON "ai_agent_tasks" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_code_changes_commit_uidx" ON "ai_agent_code_changes" USING btree ("repo","sha") WHERE "ai_agent_code_changes"."kind" = 'commit';--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_code_changes_pr_uidx" ON "ai_agent_code_changes" USING btree ("repo","pr_number") WHERE "ai_agent_code_changes"."kind" = 'pull_request';--> statement-breakpoint
CREATE INDEX "ai_agent_code_changes_agent_idx" ON "ai_agent_code_changes" USING btree ("agent_id","recorded_at");--> statement-breakpoint
CREATE INDEX "ai_agent_code_changes_task_idx" ON "ai_agent_code_changes" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "ai_agent_contacts_task_idx" ON "ai_agent_contacts" USING btree ("task_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_agent_contacts_agent_idx" ON "ai_agent_contacts" USING btree ("agent_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_agent_contacts_status_idx" ON "ai_agent_contacts" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_contacts_provider_message_uidx" ON "ai_agent_contacts" USING btree ("provider","provider_message_id") WHERE "ai_agent_contacts"."provider_message_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ai_agent_decisions_task_idx" ON "ai_agent_decisions" USING btree ("task_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_agent_decisions_agent_idx" ON "ai_agent_decisions" USING btree ("agent_id","created_at");--> statement-breakpoint
ALTER TABLE "ai_agent_events" ADD CONSTRAINT "ai_agent_events_org_task_id_ai_agent_tasks_id_fk" FOREIGN KEY ("org_task_id") REFERENCES "public"."ai_agent_tasks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_parent_fk" FOREIGN KEY ("parent_agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_agent_events_org_task_idx" ON "ai_agent_events" USING btree ("org_task_id","seq");--> statement-breakpoint
CREATE INDEX "ai_agents_parent_idx" ON "ai_agents" USING btree ("parent_agent_id");--> statement-breakpoint
CREATE INDEX "ai_agents_department_idx" ON "ai_agents" USING btree ("department","tier");--> statement-breakpoint
ALTER TABLE "ai_agent_events" ADD CONSTRAINT "ai_agent_events_task_has_execution" CHECK ("ai_agent_events"."type"::text LIKE 'agent.%' OR "ai_agent_events"."execution_id" IS NOT NULL OR "ai_agent_events"."org_task_id" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_tools_not_prohibited" CHECK (NOT ("ai_agents"."permitted_tools" && "ai_agents"."prohibited_actions"));--> statement-breakpoint
ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_org_shape" CHECK (("ai_agents"."tier" <> 'executive'
          OR ("ai_agents"."department" = 'ceo' AND "ai_agents"."parent_agent_id" IS NULL))
        AND ("ai_agents"."tier" <> 'lead'
          OR ("ai_agents"."department" IS NOT NULL AND "ai_agents"."department" <> 'ceo'
              AND "ai_agents"."parent_agent_id" IS NOT NULL))
        AND ("ai_agents"."tier" <> 'task' OR "ai_agents"."department" IS DISTINCT FROM 'ceo')
        AND "ai_agents"."parent_agent_id" IS DISTINCT FROM "ai_agents"."id");--> statement-breakpoint
ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_lists_bounded" CHECK (cardinality("ai_agents"."permitted_tools") <= 100
        AND cardinality("ai_agents"."integrations") <= 100
        AND cardinality("ai_agents"."approval_actions") <= 100
        AND cardinality("ai_agents"."prohibited_actions") <= 100);--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- D-0051: rules a CHECK cannot express. Each raises check_violation with the
-- constraint name set, so a test can assert which rule refused the row.
-- ---------------------------------------------------------------------------

-- An agent's parent is the right kind, in the same department, and not a loop.
CREATE FUNCTION "ai_agents_parent_placement"() RETURNS trigger AS $$
DECLARE
  parent_tier "ai_agent_tier";
  parent_dept "ai_agent_department";
  cur uuid;
  hops integer := 0;
BEGIN
  IF NEW.parent_agent_id IS NULL THEN
    RETURN NEW;
  END IF;
  -- One placement at a time (the service takes the same lock): two moves that
  -- are each fine against the committed chart could loop together. The lock is
  -- held to the end of the transaction, so the next walk sees this one's row.
  PERFORM pg_advisory_xact_lock(hashtext('bridgeknowledge:agent-hierarchy'));
  SELECT "tier", "department" INTO parent_tier, parent_dept
    FROM "ai_agents" WHERE "id" = NEW.parent_agent_id;
  IF NEW."tier" = 'lead' AND parent_tier <> 'executive' THEN
    RAISE EXCEPTION 'a department lead reports to the executive'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agents_parent_placement';
  END IF;
  IF NEW."tier" = 'task' THEN
    IF parent_tier = 'executive' THEN
      RAISE EXCEPTION 'a task agent reports to a lead, not the executive'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agents_parent_placement';
    END IF;
    IF NEW."department" IS DISTINCT FROM parent_dept THEN
      RAISE EXCEPTION 'a task agent is in the same department as its parent'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agents_parent_placement';
    END IF;
  END IF;
  -- No loop: walk up from the new parent; reaching this agent is a cycle.
  cur := NEW.parent_agent_id;
  WHILE cur IS NOT NULL LOOP
    IF cur = NEW."id" THEN
      RAISE EXCEPTION 'an agent cannot be its own ancestor'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agents_no_cycle';
    END IF;
    hops := hops + 1;
    IF hops > 10 THEN
      RAISE EXCEPTION 'the agent hierarchy is too deep'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agents_no_cycle';
    END IF;
    SELECT "parent_agent_id" INTO cur FROM "ai_agents" WHERE "id" = cur;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "ai_agents_parent_placement"
  BEFORE INSERT OR UPDATE OF "tier", "department", "parent_agent_id" ON "ai_agents"
  FOR EACH ROW EXECUTE FUNCTION "ai_agents_parent_placement"();--> statement-breakpoint

-- The task tree: depth is set from the parent, a parent never changes, a
-- finished task stays finished, and a task is not done while a subtask is open.
CREATE FUNCTION "ai_agent_tasks_tree_guard"() RETURNS trigger AS $$
DECLARE
  parent_depth smallint;
  parent_status "ai_task_status";
  open_children integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."parent_task_id" IS NULL THEN
      NEW."depth" := 0;
    ELSE
      SELECT "depth", "status" INTO parent_depth, parent_status
        FROM "ai_agent_tasks" WHERE "id" = NEW."parent_task_id";
      IF parent_status IN ('done', 'failed', 'cancelled') THEN
        RAISE EXCEPTION 'a finished task cannot get a subtask'
          USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_tasks_parent_open';
      END IF;
      IF parent_depth + 1 > 3 THEN
        RAISE EXCEPTION 'tasks are at most four levels deep'
          USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_tasks_depth_limit';
      END IF;
      NEW."depth" := parent_depth + 1;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW."parent_task_id" IS DISTINCT FROM OLD."parent_task_id" THEN
    RAISE EXCEPTION 'a task cannot be moved to another parent'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_tasks_parent_fixed';
  END IF;
  IF OLD."status" IN ('done', 'failed', 'cancelled')
     AND NEW."status" IS DISTINCT FROM OLD."status" THEN
    RAISE EXCEPTION 'a finished task cannot change status'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_tasks_finished_is_final';
  END IF;
  IF NEW."status" = 'done' AND OLD."status" <> 'done' THEN
    SELECT count(*) INTO open_children FROM "ai_agent_tasks"
      WHERE "parent_task_id" = NEW."id"
        AND "status" NOT IN ('done', 'failed', 'cancelled');
    IF open_children > 0 THEN
      RAISE EXCEPTION 'a task is done only when all of its subtasks are finished'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_tasks_children_unfinished';
    END IF;
  END IF;
  NEW."updated_at" := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "ai_agent_tasks_tree_guard"
  BEFORE INSERT OR UPDATE ON "ai_agent_tasks"
  FOR EACH ROW EXECUTE FUNCTION "ai_agent_tasks_tree_guard"();--> statement-breakpoint

-- Decisions are history: no UPDATE, no DELETE.
CREATE FUNCTION "ai_agent_decisions_append_only"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ai_agent_decisions is history and cannot be changed or deleted'
    USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_decisions_append_only';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "ai_agent_decisions_append_only"
  BEFORE UPDATE OR DELETE ON "ai_agent_decisions"
  FOR EACH ROW EXECUTE FUNCTION "ai_agent_decisions_append_only"();--> statement-breakpoint

-- A contact starts drafted, moves only along the approval path, and is "sent"
-- only against a CONSUMED approval of the same agent. Final states never change.
CREATE FUNCTION "ai_agent_contacts_guard"() RETURNS trigger AS $$
DECLARE
  approval_status "ai_approval_status";
  approval_agent uuid;
  approval_action text;
BEGIN
  -- Whatever approval a contact names must be an approval to SEND a contact.
  IF NEW."approval_id" IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW."approval_id" IS DISTINCT FROM OLD."approval_id") THEN
    SELECT "action_key" INTO approval_action
      FROM "ai_agent_approvals" WHERE "id" = NEW."approval_id";
    IF approval_action IS DISTINCT FROM 'contact.send' THEN
      RAISE EXCEPTION 'a contact can only rest on a contact.send approval'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_contacts_approval_action';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW."status" <> 'drafted' THEN
      RAISE EXCEPTION 'a contact starts as a draft'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_contacts_starts_drafted';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD."status" IN ('sent', 'failed', 'cancelled')
     AND (to_jsonb(NEW) - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'updated_at') THEN
    RAISE EXCEPTION 'a finished contact cannot be changed'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_contacts_final_is_final';
  END IF;
  IF NEW."status" IS DISTINCT FROM OLD."status" THEN
    IF NOT (
      (OLD."status" = 'drafted' AND NEW."status" IN ('awaiting_approval', 'cancelled'))
      OR (OLD."status" = 'awaiting_approval' AND NEW."status" IN ('approved', 'cancelled'))
      OR (OLD."status" = 'approved' AND NEW."status" IN ('sent', 'failed', 'cancelled'))
    ) THEN
      RAISE EXCEPTION 'a contact cannot go from % to %', OLD."status", NEW."status"
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_contacts_transition';
    END IF;
  END IF;
  IF NEW."status" IN ('awaiting_approval', 'approved') AND NEW."approval_id" IS NULL THEN
    RAISE EXCEPTION 'a contact waiting on or given an approval names it'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_contacts_needs_approval';
  END IF;
  IF NEW."status" = 'sent' THEN
    SELECT "status", "agent_id" INTO approval_status, approval_agent
      FROM "ai_agent_approvals" WHERE "id" = NEW."approval_id";
    IF approval_status IS DISTINCT FROM 'consumed' OR approval_agent <> NEW."agent_id" THEN
      RAISE EXCEPTION 'a send needs a consumed approval of the same agent'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_contacts_send_needs_consumed_approval';
    END IF;
  END IF;
  NEW."updated_at" := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "ai_agent_contacts_guard"
  BEFORE INSERT OR UPDATE ON "ai_agent_contacts"
  FOR EACH ROW EXECUTE FUNCTION "ai_agent_contacts_guard"();--> statement-breakpoint
-- One approval authorises one message. (Not in the Drizzle schema, like the
-- triggers above: drizzle-kit reads the schema, and this is a hand-written rule.)
CREATE UNIQUE INDEX "ai_agent_contacts_approval_uidx" ON "ai_agent_contacts" USING btree ("approval_id") WHERE "approval_id" IS NOT NULL;--> statement-breakpoint

-- A code change keeps its identity; verification only goes forward.
CREATE FUNCTION "ai_agent_code_changes_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."kind" <> OLD."kind" OR NEW."repo" <> OLD."repo"
     OR NEW."branch" <> OLD."branch" OR NEW."agent_id" <> OLD."agent_id"
     OR NEW."sha" IS DISTINCT FROM OLD."sha"
     OR NEW."pr_number" IS DISTINCT FROM OLD."pr_number" THEN
    RAISE EXCEPTION 'a recorded code change keeps its identity'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_code_changes_identity_fixed';
  END IF;
  IF OLD."source" = 'github' AND NEW."source" = 'reported' THEN
    RAISE EXCEPTION 'a verified code change cannot become unverified'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ai_agent_code_changes_verification_final';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "ai_agent_code_changes_guard"
  BEFORE UPDATE ON "ai_agent_code_changes"
  FOR EACH ROW EXECUTE FUNCTION "ai_agent_code_changes_guard"();
