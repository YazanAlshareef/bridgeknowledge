CREATE TYPE "public"."admissions_enquiry_status" AS ENUM('needs_info', 'drafted', 'approved', 'sent', 'response_received', 'closed');--> statement-breakpoint
CREATE TABLE "admissions_enquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"application_id" uuid NOT NULL,
	"school_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"status" "admissions_enquiry_status" DEFAULT 'needs_info' NOT NULL,
	"flags" text[] DEFAULT '{}'::text[] NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"created_by_user_id" uuid,
	"approved_by_user_id" uuid,
	"approved_at" timestamp with time zone,
	"acknowledgement_note" text,
	"sent_by_user_id" uuid,
	"sent_at" timestamp with time zone,
	"sent_note" text,
	"response_note" text,
	"response_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admissions_enquiries_reference_unique" UNIQUE("reference"),
	CONSTRAINT "admissions_enquiries_reference_format" CHECK ("admissions_enquiries"."reference" ~ '^ENQ-[A-Z0-9]{8}$'),
	CONSTRAINT "admissions_enquiries_text_limits" CHECK (length("admissions_enquiries"."subject") BETWEEN 1 AND 150
        AND length("admissions_enquiries"."body") BETWEEN 1 AND 4000
        AND ("admissions_enquiries"."acknowledgement_note" IS NULL OR length("admissions_enquiries"."acknowledgement_note") <= 1000)
        AND ("admissions_enquiries"."sent_note" IS NULL OR length("admissions_enquiries"."sent_note") <= 1000)
        AND ("admissions_enquiries"."response_note" IS NULL OR length("admissions_enquiries"."response_note") <= 1000)),
	CONSTRAINT "admissions_enquiries_approved_has_time" CHECK ("admissions_enquiries"."status" NOT IN ('approved','sent','response_received') OR "admissions_enquiries"."approved_at" IS NOT NULL),
	CONSTRAINT "admissions_enquiries_unapproved_has_no_approval" CHECK ("admissions_enquiries"."status" NOT IN ('needs_info','drafted') OR "admissions_enquiries"."approved_at" IS NULL),
	CONSTRAINT "admissions_enquiries_sent_has_time_and_note" CHECK ("admissions_enquiries"."status" NOT IN ('sent','response_received') OR ("admissions_enquiries"."sent_at" IS NOT NULL AND "admissions_enquiries"."sent_note" IS NOT NULL)),
	CONSTRAINT "admissions_enquiries_response_has_words" CHECK ("admissions_enquiries"."status" <> 'response_received' OR ("admissions_enquiries"."response_note" IS NOT NULL AND "admissions_enquiries"."response_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "admissions_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enquiry_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"actor_user_id" uuid,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admissions_events_summary_length" CHECK (length("admissions_events"."summary") BETWEEN 1 AND 300)
);
--> statement-breakpoint
ALTER TABLE "admissions_enquiries" ADD CONSTRAINT "admissions_enquiries_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_enquiries" ADD CONSTRAINT "admissions_enquiries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_enquiries" ADD CONSTRAINT "admissions_enquiries_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_enquiries" ADD CONSTRAINT "admissions_enquiries_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_enquiries" ADD CONSTRAINT "admissions_enquiries_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_enquiries" ADD CONSTRAINT "admissions_enquiries_sent_by_user_id_users_id_fk" FOREIGN KEY ("sent_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_events" ADD CONSTRAINT "admissions_events_enquiry_id_admissions_enquiries_id_fk" FOREIGN KEY ("enquiry_id") REFERENCES "public"."admissions_enquiries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_events" ADD CONSTRAINT "admissions_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admissions_enquiries_queue_idx" ON "admissions_enquiries" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_enquiries_one_open_uidx" ON "admissions_enquiries" USING btree ("application_id") WHERE "admissions_enquiries"."status" <> 'closed';--> statement-breakpoint
CREATE INDEX "admissions_events_enquiry_idx" ON "admissions_events" USING btree ("enquiry_id","created_at");
--> statement-breakpoint
-- Hand-written (D-0040). What a person approved is what is sent: once an
-- enquiry carries an approval, its subject and body cannot change. Withdrawing
-- the approval (approved_at back to NULL) and editing in one statement is the
-- only way through, and it leaves the enquiry unapproved again.
CREATE FUNCTION "admissions_enquiries_freeze_approved"() RETURNS trigger AS $$
BEGIN
  IF OLD.approved_at IS NOT NULL AND NEW.approved_at IS NOT DISTINCT FROM OLD.approved_at
     AND (NEW.subject IS DISTINCT FROM OLD.subject OR NEW.body IS DISTINCT FROM OLD.body) THEN
    RAISE EXCEPTION 'an approved enquiry cannot be edited; withdraw the approval first'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "admissions_enquiries_freeze_approved"
  BEFORE UPDATE ON "admissions_enquiries"
  FOR EACH ROW EXECUTE FUNCTION "admissions_enquiries_freeze_approved"();
--> statement-breakpoint
-- History cannot be edited. The one change allowed is the foreign key clearing a
-- deleted staff member; deletion stays possible so removing an account (or an
-- application) removes its enquiries.
CREATE FUNCTION "admissions_events_no_update"() RETURNS trigger AS $$
BEGIN
  IF NEW.actor_user_id IS NULL AND OLD.actor_user_id IS NOT NULL
     AND NEW.id = OLD.id AND NEW.enquiry_id = OLD.enquiry_id
     AND NEW.kind = OLD.kind AND NEW.summary = OLD.summary
     AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'admissions_events is history and cannot be updated'
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "admissions_events_no_update"
  BEFORE UPDATE ON "admissions_events"
  FOR EACH ROW EXECUTE FUNCTION "admissions_events_no_update"();
