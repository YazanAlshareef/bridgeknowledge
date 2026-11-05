CREATE TABLE "course_intakes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"places_note" text,
	CONSTRAINT "course_intakes_end_after_start" CHECK ("course_intakes"."ends_on" is null or "course_intakes"."ends_on" >= "course_intakes"."starts_on")
);
--> statement-breakpoint
CREATE TABLE "course_price_tiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"from_weeks" integer NOT NULL,
	"price_minor" integer NOT NULL,
	CONSTRAINT "course_price_tiers_from_weeks_positive" CHECK ("course_price_tiers"."from_weeks" >= 1),
	CONSTRAINT "course_price_tiers_price_non_negative" CHECK ("course_price_tiers"."price_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "school_accreditations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"body" text NOT NULL,
	"kind" text NOT NULL,
	"registration_number" text,
	"register_url" text,
	"register_shows" text,
	"checked_on" date,
	"confidence" text DEFAULT 'unverified' NOT NULL,
	CONSTRAINT "school_accreditations_body_not_blank" CHECK (length(btrim("school_accreditations"."body")) > 0),
	CONSTRAINT "school_accreditations_kind_valid" CHECK ("school_accreditations"."kind" in ('quality', 'registration', 'claim_unverified')),
	CONSTRAINT "school_accreditations_confidence_valid" CHECK ("school_accreditations"."confidence" in ('verified', 'reported', 'unverified')),
	CONSTRAINT "school_accreditations_claim_not_verified" CHECK ("school_accreditations"."kind" <> 'claim_unverified' or "school_accreditations"."confidence" <> 'verified'),
	CONSTRAINT "school_accreditations_registration_needs_number" CHECK ("school_accreditations"."kind" <> 'registration' or ("school_accreditations"."registration_number" is not null and length(btrim("school_accreditations"."registration_number")) > 0)),
	CONSTRAINT "school_accreditations_verified_needs_source" CHECK ("school_accreditations"."confidence" <> 'verified' or ("school_accreditations"."register_url" is not null and "school_accreditations"."checked_on" is not null)),
	CONSTRAINT "school_accreditations_register_url_https" CHECK (("school_accreditations"."register_url" is null or "school_accreditations"."register_url" ~ '^https://[^[:space:]]+$'))
);
--> statement-breakpoint
CREATE TABLE "school_faqs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"question_en" text NOT NULL,
	"answer_en" text NOT NULL,
	"question_ar" text,
	"answer_ar" text,
	CONSTRAINT "school_faqs_text_not_blank" CHECK (length(btrim("school_faqs"."question_en")) > 0 and length(btrim("school_faqs"."answer_en")) > 0),
	CONSTRAINT "school_faqs_arabic_pair" CHECK (("school_faqs"."question_ar" is null) = ("school_faqs"."answer_ar" is null)),
	CONSTRAINT "school_faqs_position_non_negative" CHECK ("school_faqs"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "school_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"label" text NOT NULL,
	"url" text NOT NULL,
	"kind" text DEFAULT 'other' NOT NULL,
	"retrieved_on" date NOT NULL,
	CONSTRAINT "school_sources_label_not_blank" CHECK (length(btrim("school_sources"."label")) > 0),
	CONSTRAINT "school_sources_url_https" CHECK ("school_sources"."url" ~ '^https://[^[:space:]]+$'),
	CONSTRAINT "school_sources_kind_valid" CHECK ("school_sources"."kind" in ('school_website', 'price_list', 'register', 'other'))
);
--> statement-breakpoint
ALTER TABLE "accommodations" ADD COLUMN "price_basis" text;--> statement-breakpoint
ALTER TABLE "accommodations" ADD COLUMN "price_note" text;--> statement-breakpoint
ALTER TABLE "accommodations" ADD COLUMN "price_source_url" text;--> statement-breakpoint
ALTER TABLE "accommodations" ADD COLUMN "price_checked_on" date;--> statement-breakpoint
ALTER TABLE "accommodations" ADD COLUMN "price_confidence" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "price_basis" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "price_note" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "price_source_url" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "price_checked_on" date;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "price_confidence" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "hours_per_week" integer;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "promo_price_minor" integer;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "promo_ends_on" date;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "promo_note" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "intake_note" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "requirements_note_en" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "requirements_note_ar" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "requires_placement_test" boolean;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "required_documents" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "school_images" ADD COLUMN "permission_reference" text;--> statement-breakpoint
ALTER TABLE "school_images" ADD COLUMN "licence" text;--> statement-breakpoint
ALTER TABLE "school_images" ADD COLUMN "attribution" text;--> statement-breakpoint
ALTER TABLE "school_images" ADD COLUMN "permission_on" date;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "summary_ar" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "description_ar" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "partner_status" text DEFAULT 'public_information' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "source_url" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "checked_on" date;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "confidence" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "address_text" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "map_url" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "latitude" numeric(9, 6);--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "longitude" numeric(9, 6);--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "contact_phone" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "contact_note" text;--> statement-breakpoint
ALTER TABLE "course_intakes" ADD CONSTRAINT "course_intakes_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_price_tiers" ADD CONSTRAINT "course_price_tiers_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_accreditations" ADD CONSTRAINT "school_accreditations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_faqs" ADD CONSTRAINT "school_faqs_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_sources" ADD CONSTRAINT "school_sources_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "course_intakes_course_starts_unique" ON "course_intakes" USING btree ("course_id","starts_on");--> statement-breakpoint
CREATE UNIQUE INDEX "course_price_tiers_course_from_unique" ON "course_price_tiers" USING btree ("course_id","from_weeks");--> statement-breakpoint
CREATE UNIQUE INDEX "school_accreditations_unique" ON "school_accreditations" USING btree ("school_id","body","kind");--> statement-breakpoint
CREATE INDEX "school_accreditations_school_idx" ON "school_accreditations" USING btree ("school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "school_faqs_school_question_unique" ON "school_faqs" USING btree ("school_id","question_en");--> statement-breakpoint
CREATE INDEX "school_faqs_school_position_idx" ON "school_faqs" USING btree ("school_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "school_sources_school_url_unique" ON "school_sources" USING btree ("school_id","url");--> statement-breakpoint
ALTER TABLE "accommodations" ADD CONSTRAINT "accommodations_price_basis_valid" CHECK ("accommodations"."price_basis" is null or "accommodations"."price_basis" in ('exact', 'from', 'estimate'));--> statement-breakpoint
ALTER TABLE "accommodations" ADD CONSTRAINT "accommodations_price_confidence_valid" CHECK ("accommodations"."price_confidence" is null or "accommodations"."price_confidence" in ('verified', 'reported', 'unverified'));--> statement-breakpoint
ALTER TABLE "accommodations" ADD CONSTRAINT "accommodations_price_basis_needs_provenance" CHECK ("accommodations"."price_basis" is null or ("accommodations"."price_source_url" is not null and "accommodations"."price_checked_on" is not null));--> statement-breakpoint
ALTER TABLE "accommodations" ADD CONSTRAINT "accommodations_price_source_https" CHECK (("accommodations"."price_source_url" is null or "accommodations"."price_source_url" ~ '^https://[^[:space:]]+$'));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_price_basis_valid" CHECK ("courses"."price_basis" is null or "courses"."price_basis" in ('exact', 'from', 'estimate'));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_price_confidence_valid" CHECK ("courses"."price_confidence" is null or "courses"."price_confidence" in ('verified', 'reported', 'unverified'));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_price_basis_needs_provenance" CHECK ("courses"."price_basis" is null or ("courses"."price_source_url" is not null and "courses"."price_checked_on" is not null));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_price_source_https" CHECK (("courses"."price_source_url" is null or "courses"."price_source_url" ~ '^https://[^[:space:]]+$'));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_hours_positive" CHECK ("courses"."hours_per_week" is null or "courses"."hours_per_week" > 0);--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_promo_complete" CHECK (("courses"."promo_price_minor" is null) = ("courses"."promo_ends_on" is null));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_promo_below_price" CHECK ("courses"."promo_price_minor" is null or ("courses"."promo_price_minor" >= 0 and "courses"."promo_price_minor" < "courses"."price_amount_minor"));--> statement-breakpoint
ALTER TABLE "school_images" ADD CONSTRAINT "school_images_permission_complete" CHECK ("school_images"."permission_reference" is null or (length(btrim("school_images"."permission_reference")) > 0 and "school_images"."licence" is not null and length(btrim("school_images"."licence")) > 0 and "school_images"."permission_on" is not null));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_partner_status_valid" CHECK ("schools"."partner_status" in ('public_information', 'invited', 'partner'));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_confidence_valid" CHECK ("schools"."confidence" is null or "schools"."confidence" in ('verified', 'reported', 'unverified'));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_source_url_https" CHECK (("schools"."source_url" is null or "schools"."source_url" ~ '^https://[^[:space:]]+$'));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_source_needs_checked_on" CHECK ("schools"."source_url" is null or "schools"."checked_on" is not null);--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_verified_needs_source" CHECK ("schools"."confidence" is distinct from 'verified' or "schools"."source_url" is not null);--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_map_url_https" CHECK (("schools"."map_url" is null or "schools"."map_url" ~ '^https://[^[:space:]]+$'));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_coordinates_valid" CHECK (("schools"."latitude" is null) = ("schools"."longitude" is null) and ("schools"."latitude" is null or ("schools"."latitude" between -90 and 90 and "schools"."longitude" between -180 and 180)));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_contact_email_shape" CHECK ("schools"."contact_email" is null or "schools"."contact_email" ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$');--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_arabic_not_blank" CHECK (("schools"."summary_ar" is null or length(btrim("schools"."summary_ar")) > 0) and ("schools"."description_ar" is null or length(btrim("schools"."description_ar")) > 0));