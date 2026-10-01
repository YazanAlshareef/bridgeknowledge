/**
 * Extra published schools, so /schools has more than one page of results.
 *
 *   pnpm e2e:pager add
 *   pnpm e2e:pager remove
 *
 * The seed has exactly 20 schools, one page, so pagination cannot be driven
 * without more. These are named "Zz Pager NN" (they sort last, so no other
 * test's "first school" changes) and each has one GBP weekly course, and "Zz Pager 01" also a whole-course package. `remove` is
 * idempotent and `add` starts from a clean slate.
 */
import { inArray, like } from "drizzle-orm";

import { db } from "@/server/db/client";
import { cities, courses, schools } from "@/server/db/schema";

const COUNT = 22;
const SLUG_PREFIX = "zz-pager-";

async function remove(): Promise<void> {
  const rows = await db()
    .select({ id: schools.id })
    .from(schools)
    .where(like(schools.slug, `${SLUG_PREFIX}%`));
  const ids = rows.map((row) => row.id);
  if (ids.length === 0) return;
  await db().delete(courses).where(inArray(courses.schoolId, ids));
  await db().delete(schools).where(inArray(schools.id, ids));
}

async function add(): Promise<void> {
  await remove();
  const [city] = await db().select({ id: cities.id }).from(cities).limit(1);
  if (!city) throw new Error("The catalogue has no city to attach schools to.");

  for (let index = 1; index <= COUNT; index += 1) {
    const number = String(index).padStart(2, "0");
    const [school] = await db()
      .insert(schools)
      .values({
        slug: `${SLUG_PREFIX}${number}`,
        name: `Zz Pager ${number}`,
        cityId: city.id,
        accreditations: [],
        status: "published",
      })
      .returning({ id: schools.id });
    await db().insert(courses).values({
      schoolId: school!.id,
      slug: "general",
      name: "General English",
      courseType: "general_english",
      minWeeks: 1,
      priceAmountMinor: 20000,
      priceCurrency: "GBP",
      priceUnit: "per_week",
      enrolmentFeeMinor: 0,
      status: "published",
    });
    if (index === 1) {
      // One school with a whole-course package as well, so a result shows a
      // weekly price and a package price each with its own unit.
      await db().insert(courses).values({
        schoolId: school!.id,
        slug: "package",
        name: "Summer package",
        courseType: "general_english",
        minWeeks: 4,
        maxWeeks: 4,
        priceAmountMinor: 90000,
        priceCurrency: "GBP",
        priceUnit: "per_course",
        enrolmentFeeMinor: 0,
        status: "published",
      });
    }
  }
}

const action = process.argv[2];
const run =
  action === "add"
    ? add()
    : action === "remove"
      ? remove()
      : Promise.reject(new Error("Usage: pnpm e2e:pager add | remove"));

run
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
