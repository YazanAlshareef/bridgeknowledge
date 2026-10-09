CREATE TYPE "public"."ai_integration_check_outcome" AS ENUM('ok', 'failed', 'skipped');--> statement-breakpoint
CREATE TABLE "ai_integration_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"integration_key" text NOT NULL,
	"outcome" "ai_integration_check_outcome" NOT NULL,
	"detail" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checked_by_user_id" uuid,
	CONSTRAINT "ai_integration_checks_key_format" CHECK ("ai_integration_checks"."integration_key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length("ai_integration_checks"."integration_key") <= 64),
	CONSTRAINT "ai_integration_checks_detail_length" CHECK (length("ai_integration_checks"."detail") <= 300)
);
--> statement-breakpoint
ALTER TABLE "ai_agents" ADD COLUMN "definition_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_integration_checks" ADD CONSTRAINT "ai_integration_checks_checked_by_user_id_users_id_fk" FOREIGN KEY ("checked_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_integration_checks_latest_idx" ON "ai_integration_checks" USING btree ("integration_key","checked_at");--> statement-breakpoint
ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_definition_version_positive" CHECK ("ai_agents"."definition_version" >= 1);