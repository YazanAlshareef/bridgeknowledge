CREATE TYPE "public"."data_request_status" AS ENUM('open', 'completed', 'declined');--> statement-breakpoint
CREATE TYPE "public"."data_request_type" AS ENUM('export', 'deletion');--> statement-breakpoint
CREATE TABLE "data_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"type" "data_request_type" NOT NULL,
	"status" "data_request_status" DEFAULT 'open' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by_user_id" uuid,
	"resolution_note" text,
	CONSTRAINT "data_requests_resolved_consistent" CHECK (("data_requests"."status" = 'open') = ("data_requests"."resolved_at" is null)),
	CONSTRAINT "data_requests_note_length" CHECK ("data_requests"."note" is null or length("data_requests"."note") <= 500)
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "terms_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "terms_version" text;--> statement-breakpoint
ALTER TABLE "data_requests" ADD CONSTRAINT "data_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_requests" ADD CONSTRAINT "data_requests_resolved_by_user_id_users_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "data_requests_one_open_per_type" ON "data_requests" USING btree ("user_id","type") WHERE "data_requests"."status" = 'open';--> statement-breakpoint
CREATE INDEX "data_requests_status_idx" ON "data_requests" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_terms_acceptance_pair" CHECK (("users"."terms_accepted_at" is null) = ("users"."terms_version" is null));