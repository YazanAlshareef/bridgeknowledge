CREATE TABLE "school_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"url" text NOT NULL,
	"alt" text NOT NULL,
	"caption" text,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_images_alt_not_blank" CHECK (length(btrim("school_images"."alt")) > 0),
	CONSTRAINT "school_images_position_non_negative" CHECK ("school_images"."position" >= 0)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_image_url" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_image_alt" text;--> statement-breakpoint
ALTER TABLE "school_images" ADD CONSTRAINT "school_images_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_images_school_position_idx" ON "school_images" USING btree ("school_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "school_images_school_url_unique" ON "school_images" USING btree ("school_id","url");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_cover_image_alt_required" CHECK (("schools"."cover_image_url" is null and "schools"."cover_image_alt" is null) or ("schools"."cover_image_url" is not null and "schools"."cover_image_alt" is not null and length(btrim("schools"."cover_image_alt")) > 0));