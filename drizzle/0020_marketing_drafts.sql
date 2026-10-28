CREATE TABLE "marketing_draft_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"draft_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"actor_user_id" uuid,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "marketing_draft_events_summary_length" CHECK (length("marketing_draft_events"."summary") BETWEEN 1 AND 300)
);
--> statement-breakpoint
CREATE TABLE "marketing_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"channel" text NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"origin" text DEFAULT 'human' NOT NULL,
	"source_school_id" uuid,
	"created_by_user_id" uuid,
	"decided_by_user_id" uuid,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	CONSTRAINT "marketing_drafts_reference_unique" UNIQUE("reference"),
	CONSTRAINT "marketing_drafts_reference_format" CHECK ("marketing_drafts"."reference" ~ '^MKT-[A-Z0-9]{8}$'),
	CONSTRAINT "marketing_drafts_channel_known" CHECK ("marketing_drafts"."channel" IN ('website','email','social')),
	CONSTRAINT "marketing_drafts_status_known" CHECK ("marketing_drafts"."status" IN ('draft','approved','published','rejected')),
	CONSTRAINT "marketing_drafts_origin_known" CHECK ("marketing_drafts"."origin" IN ('human','agent')),
	CONSTRAINT "marketing_drafts_locale_known" CHECK ("marketing_drafts"."locale" IN ('en','ar')),
	CONSTRAINT "marketing_drafts_text_limits" CHECK (length("marketing_drafts"."title") BETWEEN 1 AND 120
        AND length("marketing_drafts"."body") BETWEEN 1 AND 2000
        AND ("marketing_drafts"."decision_note" IS NULL OR length("marketing_drafts"."decision_note") <= 500)),
	CONSTRAINT "marketing_drafts_decided_iff" CHECK (("marketing_drafts"."status" = 'draft') = ("marketing_drafts"."decided_at" IS NULL)),
	CONSTRAINT "marketing_drafts_published_iff" CHECK (("marketing_drafts"."status" = 'published') = ("marketing_drafts"."published_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "marketing_draft_events" ADD CONSTRAINT "marketing_draft_events_draft_id_marketing_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."marketing_drafts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing_draft_events" ADD CONSTRAINT "marketing_draft_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing_drafts" ADD CONSTRAINT "marketing_drafts_source_school_id_schools_id_fk" FOREIGN KEY ("source_school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing_drafts" ADD CONSTRAINT "marketing_drafts_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing_drafts" ADD CONSTRAINT "marketing_drafts_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "marketing_draft_events_draft_idx" ON "marketing_draft_events" USING btree ("draft_id","created_at");--> statement-breakpoint
CREATE INDEX "marketing_drafts_queue_idx" ON "marketing_drafts" USING btree ("status","created_at");--> statement-breakpoint
-- History is append-only. The one allowed change is the foreign key nulling the
-- actor when a staff account is deleted (ON DELETE SET NULL).
CREATE FUNCTION "marketing_draft_events_no_update"() RETURNS trigger AS $$
BEGIN
  IF NEW.actor_user_id IS NULL AND OLD.actor_user_id IS NOT NULL
     AND NEW.id = OLD.id AND NEW.draft_id = OLD.draft_id
     AND NEW.kind = OLD.kind AND NEW.summary = OLD.summary
     AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'marketing_draft_events is history and cannot be updated'
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "marketing_draft_events_no_update"
  BEFORE UPDATE ON "marketing_draft_events"
  FOR EACH ROW EXECUTE FUNCTION "marketing_draft_events_no_update"();
