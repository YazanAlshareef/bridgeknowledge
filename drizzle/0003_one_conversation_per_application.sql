DROP INDEX "conversations_application_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_application_unique" ON "conversations" USING btree ("application_id");