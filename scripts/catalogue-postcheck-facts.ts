/**
 * The read-only questions the catalogue post-check asks the database, shared
 * by `pnpm exec tsx scripts/catalogue-postcheck.ts --after-apply` (GitHub
 * workflow) and the Vercel deploy load (scripts/catalogue-deploy.ts). SELECT
 * only: `query` is always a read-only transaction.
 */
import { sql } from "drizzle-orm";

import { DEMO_SCHOOL_SLUGS } from "@/server/domain/catalogue-import";

import { denylistHits, type PostcheckFacts } from "./catalogue-postcheck-rules";

export type Rows = Record<string, unknown>[];
export type PostcheckQuery = (q: ReturnType<typeof sql>) => Promise<Rows>;

const slugs = (rows: Rows, key = "slug") => rows.map((r) => String(r[key]));

export async function collectPostcheckFacts(
  q: PostcheckQuery,
): Promise<PostcheckFacts> {
  const demo = sql.join(
    DEMO_SCHOOL_SLUGS.map((s) => sql`${s}`),
    sql`, `,
  );
  const counts = await q(
    sql`select status::text as status, count(*)::int as n from schools group by status`,
  );
  const n = (status: string) =>
    Number(counts.find((c) => c.status === status)?.n ?? 0);
  const nonArchived = await q(
    sql`select slug, name, website_url from schools where status <> 'archived'`,
  );
  return {
    publishedSchools: n("published"),
    draftSchools: n("draft"),
    archivedSchools: n("archived"),
    publishedWithoutCheckedOn: slugs(
      await q(
        sql`select slug from schools where status = 'published' and checked_on is null order by slug`,
      ),
    ),
    publishedWithoutSource: slugs(
      await q(
        sql`select slug from schools where status = 'published' and source_url is null order by slug`,
      ),
    ),
    publishedWithoutPublishedCourse: slugs(
      await q(
        sql`select s.slug from schools s where s.status = 'published'
              and not exists (select 1 from courses c where c.school_id = s.id and c.status = 'published')
              order by s.slug`,
      ),
    ),
    denylisted: denylistHits(
      nonArchived.map((r) => ({
        slug: String(r.slug),
        name: String(r.name),
        websiteUrl: r.website_url ? String(r.website_url) : null,
      })),
    ),
    demoStillPublished: slugs(
      await q(
        sql`select slug from schools where status = 'published' and slug in (${demo}) order by slug`,
      ),
    ),
    publishedCoursesWithoutBasis: slugs(
      await q(
        sql`select s.slug || '/' || c.slug as k from courses c join schools s on s.id = c.school_id
              where c.status = 'published' and s.status = 'published' and c.price_basis is null order by 1`,
      ),
      "k",
    ),
    fromOrEstimateWithoutLadder: slugs(
      await q(
        sql`select s.slug || '/' || c.slug as k from courses c join schools s on s.id = c.school_id
              where c.status = 'published' and s.status = 'published'
                and c.price_basis in ('from', 'estimate')
                and not exists (select 1 from course_price_tiers t where t.course_id = c.id) order by 1`,
      ),
      "k",
    ),
    unpublishedFeeMismatch: slugs(
      await q(
        sql`select s.slug || '/' || c.slug as k from courses c join schools s on s.id = c.school_id
              where c.enrolment_fee_published = false and c.enrolment_fee_minor <> 0 order by 1`,
      ),
      "k",
    ),
    coursesWithPublishedZeroFee: Number(
      (
        await q(
          sql`select count(*)::int as n from courses c join schools s on s.id = c.school_id
                where c.status = 'published' and s.status = 'published'
                  and c.enrolment_fee_published = true and c.enrolment_fee_minor = 0`,
        )
      )[0]?.n ?? 0,
    ),
    importedNotPublicInformation: slugs(
      await q(
        sql`select slug from schools where partner_status <> 'public_information' and checked_on is not null order by slug`,
      ),
    ),
    demoCoursesStillPublished: Number(
      (
        await q(
          sql`select count(*)::int as n from courses c join schools s on s.id = c.school_id
                where s.status = 'archived' and s.slug in (${demo}) and c.status = 'published'`,
        )
      )[0]?.n ?? 0,
    ),
    demoAccommodationsStillPublished: Number(
      (
        await q(
          sql`select count(*)::int as n from accommodations a join schools s on s.id = a.school_id
                where s.status = 'archived' and s.slug in (${demo}) and a.status = 'published'`,
        )
      )[0]?.n ?? 0,
    ),
    coursesWithUnpublishedFee: Number(
      (
        await q(
          sql`select count(*)::int as n from courses c join schools s on s.id = c.school_id
                where c.status = 'published' and s.status = 'published' and c.enrolment_fee_published = false`,
        )
      )[0]?.n ?? 0,
    ),
  };
}
