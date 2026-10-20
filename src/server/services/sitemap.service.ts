import { and, asc, eq, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import { courses, schools } from "@/server/db/schema";
import type { PublicationStatus } from "@/server/domain/enums";

const PUBLISHED = "published" satisfies PublicationStatus;

export interface SitemapEntry {
  /** Path from the site root, such as `/schools/some-school`. */
  path: string;
  lastModified: Date;
}

/**
 * The public catalogue pages a crawler should know about: every listable
 * school and each of its published courses.
 *
 * "Listable" is the same rule the search results and the destination filters
 * use (`DestinationsService`): a published school with at least one published
 * course. A page the search would never show is not advertised either. Only
 * public, published records are read, so no actor is needed.
 */
export class SitemapService {
  async catalogueEntries(): Promise<SitemapEntry[]> {
    const listable = and(
      eq(schools.status, PUBLISHED),
      sql`exists (select 1 from ${courses}
                   where ${eq(courses.schoolId, schools.id)}
                     and ${eq(courses.status, PUBLISHED)})`,
    );

    const [schoolRows, courseRows] = await Promise.all([
      db()
        .select({ slug: schools.slug, updatedAt: schools.updatedAt })
        .from(schools)
        .where(listable)
        .orderBy(asc(schools.slug)),
      db()
        .select({
          schoolSlug: schools.slug,
          courseSlug: courses.slug,
          updatedAt: courses.updatedAt,
        })
        .from(courses)
        .innerJoin(schools, eq(schools.id, courses.schoolId))
        .where(and(listable, eq(courses.status, PUBLISHED)))
        .orderBy(asc(schools.slug), asc(courses.slug)),
    ]);

    return [
      ...schoolRows.map((row) => ({
        path: `/schools/${row.slug}`,
        lastModified: row.updatedAt,
      })),
      ...courseRows.map((row) => ({
        path: `/schools/${row.schoolSlug}/courses/${row.courseSlug}`,
        lastModified: row.updatedAt,
      })),
    ];
  }
}
