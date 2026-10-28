CREATE TABLE "price_change_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"actor_user_id" uuid,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_change_events_summary_length" CHECK (length("price_change_events"."summary") BETWEEN 1 AND 300)
);
--> statement-breakpoint
CREATE TABLE "price_change_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"current_price_minor" integer NOT NULL,
	"proposed_price_minor" integer NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'proposed' NOT NULL,
	"proposed_by_user_id" uuid,
	"decided_by_user_id" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"applied_by_user_id" uuid,
	"applied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_change_proposals_status" CHECK ("price_change_proposals"."status" IN ('proposed','approved','rejected','applied','withdrawn','stale')),
	CONSTRAINT "price_change_proposals_amounts" CHECK ("price_change_proposals"."proposed_price_minor" > 0
        AND "price_change_proposals"."proposed_price_minor" <= 100000000
        AND "price_change_proposals"."current_price_minor" >= 0
        AND "price_change_proposals"."proposed_price_minor" <> "price_change_proposals"."current_price_minor"),
	CONSTRAINT "price_change_proposals_currency" CHECK ("price_change_proposals"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "price_change_proposals_text" CHECK (length("price_change_proposals"."reason") BETWEEN 10 AND 500
        AND ("price_change_proposals"."decision_note" IS NULL OR length("price_change_proposals"."decision_note") <= 500)),
	CONSTRAINT "price_change_proposals_decided" CHECK (("price_change_proposals"."status" <> 'proposed' OR "price_change_proposals"."decided_at" IS NULL)
        AND ("price_change_proposals"."status" NOT IN ('approved','rejected','applied') OR "price_change_proposals"."decided_at" IS NOT NULL)),
	CONSTRAINT "price_change_proposals_applied_iff" CHECK (("price_change_proposals"."status" = 'applied') = ("price_change_proposals"."applied_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "price_change_events" ADD CONSTRAINT "price_change_events_proposal_id_price_change_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."price_change_proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_change_events" ADD CONSTRAINT "price_change_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_change_proposals" ADD CONSTRAINT "price_change_proposals_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_change_proposals" ADD CONSTRAINT "price_change_proposals_proposed_by_user_id_users_id_fk" FOREIGN KEY ("proposed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_change_proposals" ADD CONSTRAINT "price_change_proposals_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_change_proposals" ADD CONSTRAINT "price_change_proposals_applied_by_user_id_users_id_fk" FOREIGN KEY ("applied_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "price_change_events_proposal_idx" ON "price_change_events" USING btree ("proposal_id","created_at");--> statement-breakpoint
CREATE INDEX "price_change_proposals_status_idx" ON "price_change_proposals" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "price_change_proposals_course_idx" ON "price_change_proposals" USING btree ("course_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "price_change_proposals_one_open_uidx" ON "price_change_proposals" USING btree ("course_id") WHERE "price_change_proposals"."status" IN ('proposed','approved');
--> statement-breakpoint
-- Hand-written (D-0047). The history of a price change cannot be edited. Deleting
-- stays possible so a deleted course (cascade) or account is not blocked by an
-- audit trigger. The one allowed update is the foreign key clearing a deleted
-- staff account (ON DELETE SET NULL).
CREATE FUNCTION "price_change_events_no_update"() RETURNS trigger AS $$
BEGIN
  IF NEW.actor_user_id IS NULL AND OLD.actor_user_id IS NOT NULL
     AND NEW.id = OLD.id AND NEW.proposal_id = OLD.proposal_id
     AND NEW.kind = OLD.kind AND NEW.summary = OLD.summary
     AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'price_change_events is history and cannot be updated'
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "price_change_events_no_update"
  BEFORE UPDATE ON "price_change_events"
  FOR EACH ROW EXECUTE FUNCTION "price_change_events_no_update"();
