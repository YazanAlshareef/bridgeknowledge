-- Data-only: clear the seed's grey "PLACEHOLDER" artwork from databases that
-- were seeded before the seed stopped writing it. A school with no real
-- photograph shows the designed city tile instead (D-0030). Idempotent and
-- narrow: only the paths the seed wrote (/seed/placeholder-*), so a real
-- photograph is never touched. The url and alt are cleared together, as the
-- schools_cover_image_alt_required check demands.
UPDATE "schools"
SET "cover_image_url" = NULL, "cover_image_alt" = NULL
WHERE "cover_image_url" LIKE '/seed/placeholder-%';
--> statement-breakpoint
DELETE FROM "school_images"
WHERE "url" LIKE '/seed/placeholder-%';
