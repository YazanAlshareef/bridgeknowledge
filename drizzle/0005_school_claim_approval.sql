-- Existing memberships were created under D-0018 (self-claim, no approval)
-- and are already in use, so they are backfilled as 'active'. Only claims
-- made from now on start as 'pending'. Adding the column with 'pending' as
-- its default would have locked every existing school account out.
ALTER TABLE "school_memberships" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "school_memberships" ALTER COLUMN "status" SET DEFAULT 'pending';--> statement-breakpoint
ALTER TABLE "school_memberships" ADD COLUMN "decided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "school_memberships" ADD COLUMN "decided_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "school_memberships" ADD CONSTRAINT "school_memberships_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_memberships_status_idx" ON "school_memberships" USING btree ("status");--> statement-breakpoint
ALTER TABLE "school_memberships" ADD CONSTRAINT "school_memberships_status_valid" CHECK ("school_memberships"."status" in ('pending', 'active', 'rejected'));