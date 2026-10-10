CREATE TYPE "public"."knowledge_audience" AS ENUM('public', 'internal');--> statement-breakpoint
CREATE TYPE "public"."knowledge_kind" AS ENUM('process', 'policy', 'faq');--> statement-breakpoint
CREATE TYPE "public"."knowledge_origin" AS ENUM('human', 'ai_suggestion');--> statement-breakpoint
CREATE TYPE "public"."knowledge_status" AS ENUM('draft', 'verified', 'retired');--> statement-breakpoint
CREATE TYPE "public"."support_case_status" AS ENUM('open', 'in_progress', 'resolved', 'closed');--> statement-breakpoint
CREATE TABLE "knowledge_article_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"article_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text,
	"body_en" text NOT NULL,
	"body_ar" text,
	"status" "knowledge_status" NOT NULL,
	"changed_by_user_id" uuid,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"kind" "knowledge_kind" NOT NULL,
	"origin" "knowledge_origin" DEFAULT 'human' NOT NULL,
	"status" "knowledge_status" DEFAULT 'draft' NOT NULL,
	"audience" "knowledge_audience" DEFAULT 'internal' NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text,
	"body_en" text NOT NULL,
	"body_ar" text,
	"source_url" text,
	"source_note" text,
	"owner_name" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"verified_at" timestamp with time zone,
	"verified_by_user_id" uuid,
	"review_due_at" timestamp with time zone,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "knowledge_articles_key_unique" UNIQUE("key"),
	CONSTRAINT "knowledge_key_format" CHECK ("knowledge_articles"."key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length("knowledge_articles"."key") <= 80),
	CONSTRAINT "knowledge_text_limits" CHECK (length("knowledge_articles"."title_en") BETWEEN 1 AND 200
        AND length("knowledge_articles"."body_en") BETWEEN 1 AND 8000
        AND ("knowledge_articles"."title_ar" IS NULL OR length("knowledge_articles"."title_ar") BETWEEN 1 AND 200)
        AND ("knowledge_articles"."body_ar" IS NULL OR length("knowledge_articles"."body_ar") BETWEEN 1 AND 8000)
        AND length("knowledge_articles"."owner_name") BETWEEN 1 AND 120),
	CONSTRAINT "knowledge_source_url_http" CHECK ("knowledge_articles"."source_url" IS NULL OR ("knowledge_articles"."source_url" ~ '^https?://[^ ]+$' AND length("knowledge_articles"."source_url") <= 300)),
	CONSTRAINT "knowledge_verified_has_provenance" CHECK ("knowledge_articles"."status" <> 'verified' OR (
        "knowledge_articles"."verified_at" IS NOT NULL
        AND "knowledge_articles"."verified_by_user_id" IS NOT NULL
        AND ("knowledge_articles"."source_url" IS NOT NULL OR "knowledge_articles"."source_note" IS NOT NULL)
      )),
	CONSTRAINT "knowledge_version_positive" CHECK ("knowledge_articles"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "support_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"user_id" uuid NOT NULL,
	"application_id" uuid,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"status" "support_case_status" DEFAULT 'open' NOT NULL,
	"assigned_to_user_id" uuid,
	"resolution_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "support_cases_reference_unique" UNIQUE("reference"),
	CONSTRAINT "support_cases_reference_format" CHECK ("support_cases"."reference" ~ '^SUP-[A-Z0-9]{8}$'),
	CONSTRAINT "support_cases_text_limits" CHECK (length("support_cases"."subject") BETWEEN 1 AND 120
        AND length("support_cases"."message") BETWEEN 1 AND 2000
        AND ("support_cases"."resolution_note" IS NULL OR length("support_cases"."resolution_note") <= 1000)
        AND "support_cases"."locale" IN ('en','ar')),
	CONSTRAINT "support_cases_resolved_iff" CHECK (("support_cases"."status" IN ('resolved','closed')) = ("support_cases"."resolved_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "knowledge_article_versions" ADD CONSTRAINT "knowledge_article_versions_article_id_knowledge_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."knowledge_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_article_versions" ADD CONSTRAINT "knowledge_article_versions_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_verified_by_user_id_users_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_cases" ADD CONSTRAINT "support_cases_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_cases" ADD CONSTRAINT "support_cases_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_cases" ADD CONSTRAINT "support_cases_assigned_to_user_id_users_id_fk" FOREIGN KEY ("assigned_to_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_versions_article_version_uidx" ON "knowledge_article_versions" USING btree ("article_id","version");--> statement-breakpoint
CREATE INDEX "knowledge_articles_status_idx" ON "knowledge_articles" USING btree ("status","audience");--> statement-breakpoint
CREATE INDEX "support_cases_queue_idx" ON "support_cases" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "support_cases_user_idx" ON "support_cases" USING btree ("user_id","created_at");--> statement-breakpoint
-- Hand-written (D-0038). Two rules the application should never have to be
-- trusted with: where an article came from cannot be rewritten, and the old text
-- of an article cannot be edited or removed except with its article.
CREATE FUNCTION "knowledge_articles_origin_immutable"() RETURNS trigger AS $$
BEGIN
  IF NEW.origin IS DISTINCT FROM OLD.origin THEN
    RAISE EXCEPTION 'knowledge_articles.origin cannot be changed (an AI suggestion cannot become a human record)'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "knowledge_articles_origin_immutable"
  BEFORE UPDATE ON "knowledge_articles"
  FOR EACH ROW EXECUTE FUNCTION "knowledge_articles_origin_immutable"();
--> statement-breakpoint
CREATE FUNCTION "knowledge_versions_no_update"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'knowledge_article_versions is history and cannot be updated'
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "knowledge_versions_no_update"
  BEFORE UPDATE ON "knowledge_article_versions"
  FOR EACH ROW EXECUTE FUNCTION "knowledge_versions_no_update"();
