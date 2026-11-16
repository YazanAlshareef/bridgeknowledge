/**
 * A throwaway course for the price-change end-to-end test (D-0047).
 *
 *   pnpm e2e:price add      # prints { courseId, name } as JSON
 *   pnpm e2e:price remove
 *
 * Applying a price change really changes a course's price, so the test must
 * never use a seeded course (other tests assert those prices). This makes one
 * clearly named DRAFT course, which no public page or search shows, and removes
 * it (its proposals and history cascade). `add` starts from a clean slate and
 * `remove` is idempotent.
 */
import { eq, like } from "drizzle-orm";

import { db } from "@/server/db/client";
import { courses, schools } from "@/server/db/schema";

const PREFIX = "zz-e2e-price-course";

async function remove(): Promise<void> {
  await db()
    .delete(courses)
    .where(like(courses.slug, `${PREFIX}%`));
}

async function add(): Promise<void> {
  await remove();
  const [school] = await db()
    .select({ id: schools.id })
    .from(schools)
    .where(eq(schools.status, "published"))
    .limit(1);
  if (!school)
    throw new Error("No school exists to attach the test course to.");
  const [course] = await db()
    .insert(courses)
    .values({
      schoolId: school.id,
      slug: `${PREFIX}-${Date.now()}`,
      name: "ZZ E2E price course",
      courseType: "general_english",
      priceAmountMinor: 100_000,
      priceCurrency: "EUR",
      status: "draft",
    })
    .returning({ id: courses.id, name: courses.name });
  // eslint-disable-next-line no-console -- stdout is this fixture's output channel
  console.log(JSON.stringify({ courseId: course.id, name: course.name }));
}

async function main(): Promise<void> {
  const action = process.argv[2];
  if (action === "add") await add();
  else if (action === "remove") await remove();
  else throw new Error("Usage: pnpm e2e:price add|remove");
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
