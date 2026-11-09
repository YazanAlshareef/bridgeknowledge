CREATE TABLE "catalogue_loads" (
	"file_sha256" text PRIMARY KEY NOT NULL,
	"loaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_count" integer,
	"archived_demo_count" integer,
	CONSTRAINT "catalogue_loads_sha256_shape" CHECK ("catalogue_loads"."file_sha256" ~ '^[0-9a-f]{64}$')
);
