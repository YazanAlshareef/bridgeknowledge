import { sql } from "drizzle-orm";
import { check, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Which catalogue data files a deploy has already loaded (D-0067). The row for
 * a file's sha256 is inserted in the SAME transaction as the import, so it
 * exists if and only if that file's data was committed. A later deploy that
 * finds the sha256 here skips the load: a forgotten Vercel variable can never
 * re-publish, re-overwrite or re-archive anything. A changed file has a new
 * sha256 and loads again. Nothing reads this table except that check.
 */
export const catalogueLoads = pgTable(
  "catalogue_loads",
  {
    fileSha256: text("file_sha256").primaryKey(),
    loadedAt: timestamp("loaded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Schools the file published (its ready rows). */
    publishedCount: integer("published_count"),
    /** Demo schools that load archived. */
    archivedDemoCount: integer("archived_demo_count"),
  },
  (t) => [
    check(
      "catalogue_loads_sha256_shape",
      sql`${t.fileSha256} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);
