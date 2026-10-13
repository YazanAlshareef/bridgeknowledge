CREATE TABLE "care_task_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"actor_user_id" uuid,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "care_task_events_summary_length" CHECK (length("care_task_events"."summary") BETWEEN 1 AND 300)
);
--> statement-breakpoint
CREATE TABLE "care_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"stage" "journey_stage" NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"draft" text NOT NULL,
	"closed_note" text,
	"closed_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "care_tasks_kind_known" CHECK ("care_tasks"."kind" IN ('stalled_stage','blocked_stage')),
	CONSTRAINT "care_tasks_status_known" CHECK ("care_tasks"."status" IN ('open','done','dismissed')),
	CONSTRAINT "care_tasks_closed_iff" CHECK (("care_tasks"."status" = 'open') = ("care_tasks"."closed_at" IS NULL)),
	CONSTRAINT "care_tasks_text_limits" CHECK (length("care_tasks"."draft") BETWEEN 1 AND 1000
        AND ("care_tasks"."closed_note" IS NULL OR length("care_tasks"."closed_note") <= 500))
);
--> statement-breakpoint
ALTER TABLE "care_task_events" ADD CONSTRAINT "care_task_events_task_id_care_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."care_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_task_events" ADD CONSTRAINT "care_task_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_tasks" ADD CONSTRAINT "care_tasks_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_tasks" ADD CONSTRAINT "care_tasks_closed_by_user_id_users_id_fk" FOREIGN KEY ("closed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "care_task_events_task_idx" ON "care_task_events" USING btree ("task_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "care_tasks_open_unique" ON "care_tasks" USING btree ("application_id","stage","kind") WHERE "care_tasks"."status" = 'open';--> statement-breakpoint
CREATE INDEX "care_tasks_queue_idx" ON "care_tasks" USING btree ("status","created_at");--> statement-breakpoint
-- History is append-only. The one allowed change is the foreign key nulling the
-- actor when a staff account is deleted (ON DELETE SET NULL).
CREATE FUNCTION "care_task_events_no_update"() RETURNS trigger AS $$
BEGIN
  IF NEW.actor_user_id IS NULL AND OLD.actor_user_id IS NOT NULL
     AND NEW.id = OLD.id AND NEW.task_id = OLD.task_id
     AND NEW.kind = OLD.kind AND NEW.summary = OLD.summary
     AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'care_task_events is history and cannot be updated'
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "care_task_events_no_update"
  BEFORE UPDATE ON "care_task_events"
  FOR EACH ROW EXECUTE FUNCTION "care_task_events_no_update"();
