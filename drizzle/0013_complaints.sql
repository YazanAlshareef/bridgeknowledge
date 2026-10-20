CREATE TYPE "public"."complaint_category" AS ENUM('service', 'school', 'payment', 'visa', 'data_privacy', 'conduct', 'other');--> statement-breakpoint
CREATE TYPE "public"."complaint_severity" AS ENUM('low', 'medium', 'high', 'urgent');--> statement-breakpoint
CREATE TYPE "public"."complaint_status" AS ENUM('new', 'triaged', 'in_progress', 'resolved', 'closed');--> statement-breakpoint
CREATE TABLE "complaint_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"complaint_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"actor_user_id" uuid,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "complaint_events_summary_length" CHECK (length("complaint_events"."summary") BETWEEN 1 AND 300)
);
--> statement-breakpoint
CREATE TABLE "complaints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"user_id" uuid NOT NULL,
	"application_id" uuid,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"category" "complaint_category" NOT NULL,
	"severity" "complaint_severity" NOT NULL,
	"flags" text[] DEFAULT '{}'::text[] NOT NULL,
	"escalated" boolean DEFAULT false NOT NULL,
	"status" "complaint_status" DEFAULT 'new' NOT NULL,
	"draft_reply" text,
	"assigned_to_user_id" uuid,
	"resolution_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "complaints_reference_unique" UNIQUE("reference"),
	CONSTRAINT "complaints_reference_format" CHECK ("complaints"."reference" ~ '^CMP-[A-Z0-9]{8}$'),
	CONSTRAINT "complaints_text_limits" CHECK (length("complaints"."subject") BETWEEN 1 AND 120
        AND length("complaints"."message") BETWEEN 1 AND 2000
        AND ("complaints"."draft_reply" IS NULL OR length("complaints"."draft_reply") <= 1500)
        AND ("complaints"."resolution_note" IS NULL OR length("complaints"."resolution_note") <= 1000)
        AND "complaints"."locale" IN ('en','ar')),
	CONSTRAINT "complaints_resolved_iff" CHECK (("complaints"."status" IN ('resolved','closed')) = ("complaints"."resolved_at" IS NOT NULL)),
	CONSTRAINT "complaints_resolved_has_note" CHECK ("complaints"."status" <> 'resolved' OR "complaints"."resolution_note" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "complaint_events" ADD CONSTRAINT "complaint_events_complaint_id_complaints_id_fk" FOREIGN KEY ("complaint_id") REFERENCES "public"."complaints"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaint_events" ADD CONSTRAINT "complaint_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_assigned_to_user_id_users_id_fk" FOREIGN KEY ("assigned_to_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "complaint_events_complaint_idx" ON "complaint_events" USING btree ("complaint_id","created_at");--> statement-breakpoint
CREATE INDEX "complaints_queue_idx" ON "complaints" USING btree ("status","severity","created_at");--> statement-breakpoint
CREATE INDEX "complaints_user_idx" ON "complaints" USING btree ("user_id","created_at");--> statement-breakpoint
-- Hand-written (D-0039). The history of a complaint cannot be edited. Deleting is
-- left possible on purpose: removing a user cascades to their complaints and
-- events, and a person's right to erasure must not be blocked by an audit trigger.
CREATE FUNCTION "complaint_events_no_update"() RETURNS trigger AS $$
BEGIN
  -- The one change allowed: the foreign key clearing the staff member of a
  -- deleted account (ON DELETE SET NULL). Nothing else about an event can change.
  IF NEW.actor_user_id IS NULL AND OLD.actor_user_id IS NOT NULL
     AND NEW.id = OLD.id AND NEW.complaint_id = OLD.complaint_id
     AND NEW.kind = OLD.kind AND NEW.summary = OLD.summary
     AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'complaint_events is history and cannot be updated'
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "complaint_events_no_update"
  BEFORE UPDATE ON "complaint_events"
  FOR EACH ROW EXECUTE FUNCTION "complaint_events_no_update"();
