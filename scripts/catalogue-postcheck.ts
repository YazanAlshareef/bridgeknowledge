/**
 * Read-only checks around a catalogue load. Every query runs inside
 * `SET TRANSACTION READ ONLY`, so the database itself refuses a write: this
 * script cannot change anything even if edited carelessly.
 *
 *   tsx scripts/catalogue-postcheck.ts --migrations
 *       Fails unless migrations 0024 and 0025 are recorded (run BEFORE the
 *       importer).
 *   tsx scripts/catalogue-postcheck.ts --after-apply
 *       Counts published and archived schools and fails on any violation in
 *       `catalogue-postcheck-rules.ts` (run AFTER an apply).
 *
 * Prints the masked host only. Exit 0 = clean, 1 = a violation or a failure.
 */
import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";

import { serverEnv } from "@/lib/env";
import { db } from "@/server/db/client";
import { DEMO_SCHOOL_SLUGS } from "@/server/domain/catalogue-import";

import { maskHost } from "./catalogue-import-guard";
import { missingMigrations, type JournalEntry } from "./catalogue-load-lib";
import {
  denylistHits,
  evaluatePostcheck,
  type PostcheckFacts,
} from "./catalogue-postcheck-rules";

const out = (line: string) => process.stdout.write(`${line}\n`);

type Rows = Record<string, unknown>[];

async function readOnly<T>(
  work: (query: (q: ReturnType<typeof sql>) => Promise<Rows>) => Promise<T>,
): Promise<T> {
  return db().transaction(async (tx) => {
    await tx.execute(sql`set transaction read only`);
    return work(async (q) => (await tx.execute(q)) as unknown as Rows);
  });
}

const slugs = (rows: Rows, key = "slug") => rows.map((r) => String(r[key]));

async function migrationsCheck(): Promise<number> {
  const journal = (
    JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8")) as {
      entries: JournalEntry[];
    }
  ).entries;
  const recorded = await readOnly((q) =>
    q(sql`select created_at from drizzle.__drizzle_migrations`),
  );
  const missing = missingMigrations(
    journal,
    recorded.map((r) => r.created_at as number | string),
  );
  if (missing.length > 0) {
    console.error(
      `::error::Migrations not recorded in this database: ${missing.join(", ")}. Apply them first (docs/catalogue/LOAD_RUNBOOK.md, step 1). Nothing was loaded.`,
    );
    return 1;
  }
  out("Migrations 0024 and 0025 are recorded.");
  return 0;
}

async function afterApplyCheck(): Promise<number> {
  const demo = sql.join(
    DEMO_SCHOOL_SLUGS.map((s) => sql`${s}`),
    sql`, `,
  );
  const facts = await readOnly(async (q): Promise<PostcheckFacts> => {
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
      coursesWithUnpublishedFee: Number(
        (
          await q(
            sql`select count(*)::int as n from courses c join schools s on s.id = c.school_id
                where c.status = 'published' and s.status = 'published' and c.enrolment_fee_published = false`,
          )
        )[0]?.n ?? 0,
      ),
    };
  });

  const result = evaluatePostcheck(facts, { expectDemoArchived: true });
  out(result.summary.join("\n"));
  for (const w of result.warnings) out(`::warning::${w}`);
  if (result.violations.length > 0) {
    for (const v of result.violations) console.error(`::error::${v}`);
    return 1;
  }
  out("Post-check clean: no violations.");
  return 0;
}

async function main(): Promise<number> {
  const mode = process.argv[2];
  if (mode !== "--migrations" && mode !== "--after-apply") {
    console.error("Usage: catalogue-postcheck.ts --migrations | --after-apply");
    return 2;
  }
  out(
    `Database host: ${maskHost(new URL(serverEnv().DATABASE_URL).hostname)} (read-only)`,
  );
  return mode === "--migrations" ? migrationsCheck() : afterApplyCheck();
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    // Never print the error object whole: a driver error can echo the address.
    console.error(
      "Post-check failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    process.exit(1);
  });
