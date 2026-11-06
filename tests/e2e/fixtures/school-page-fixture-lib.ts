/**
 * Schools with what the seed does not have, so a school's page can be driven
 * through every branch of it.
 *
 *   pnpm e2e:school-page add
 *   pnpm e2e:school-page remove
 *
 * The seed's schools each have one currency, three courses, two
 * accommodation options, no photographs and no description. These are named
 * "Zz Page ..." (they sort last, so no other test's "first school" changes):
 *
 * - `zz-page-rich`: a gallery of three photographs, a description and
 *   website, eight courses (so the list groups by type) priced in two
 *   currencies and two units, a course with no limits and a junior one with
 *   an age range, and three accommodation options including a women-only one.
 * - `zz-page-bare`: one course that sets nothing optional, no accommodation,
 *   no text about the school and no photographs: the tab strip loses
 *   everything but the overview and the courses.
 *
 * `remove` is idempotent, also removes any application made to these schools,
and `add` starts from a clean slate. The photographs
 * are the app's own icons (a path on this origin), so nothing is fetched from
 * the network.
 */
import { inArray, like } from "drizzle-orm";

import { db } from "@/server/db/client";
import {
  accommodations,
  applications,
  cities,
  coursePriceTiers,
  courses,
  schoolImages,
  schools,
} from "@/server/db/schema";

const SLUG_PREFIX = "zz-page-";
export const RICH_SLUG = `${SLUG_PREFIX}rich`;
export const BARE_SLUG = `${SLUG_PREFIX}bare`;
export const LADDER_SLUG = `${SLUG_PREFIX}ladder`;

export async function removeFixture(): Promise<void> {
  const rows = await db()
    .select({ id: schools.id })
    .from(schools)
    .where(like(schools.slug, `${SLUG_PREFIX}%`));
  const ids = rows.map((row) => row.id);
  if (ids.length === 0) return;
  // One transaction, so a failure leaves the fixture whole rather than half
  // gone. Applications come first: their foreign keys to courses and schools
  // are `restrict`, so a developer who applied to a fixture school (the page
  // invites it) would otherwise make this fail, and `add` with it. Their
  // events, messages and documents cascade.
  await db().transaction(async (tx) => {
    await tx.delete(applications).where(inArray(applications.schoolId, ids));
    await tx.delete(courses).where(inArray(courses.schoolId, ids));
    await tx
      .delete(accommodations)
      .where(inArray(accommodations.schoolId, ids));
    await tx.delete(schoolImages).where(inArray(schoolImages.schoolId, ids));
    await tx.delete(schools).where(inArray(schools.id, ids));
  });
}

type CourseInsert = typeof courses.$inferInsert;

export async function addFixture(): Promise<void> {
  await removeFixture();
  const [city] = await db()
    .select({ id: cities.id })
    .from(cities)
    .where(like(cities.slug, "london"))
    .limit(1);
  if (!city) throw new Error("The catalogue has no London to attach to.");

  const [rich] = await db()
    .insert(schools)
    .values({
      slug: RICH_SLUG,
      name: "Zz Page Rich Academy",
      cityId: city.id,
      summary:
        "A fixture school with photographs, two currencies and a long list of courses.",
      description:
        "First paragraph about the fixture school.\n\nSecond paragraph, after a blank line.",
      websiteUrl: "https://example.test/rich",
      accreditations: ["British Council", "English UK"],
      yearFounded: 2005,
      status: "published",
    })
    .returning({ id: schools.id });
  const richId = rich!.id;

  const course = (
    slug: string,
    name: string,
    overrides: Partial<CourseInsert>,
  ): CourseInsert => ({
    schoolId: richId,
    slug,
    name,
    courseType: "general_english",
    minWeeks: 2,
    maxWeeks: 24,
    priceAmountMinor: 24000,
    priceCurrency: "GBP",
    priceUnit: "per_week",
    enrolmentFeeMinor: 6000,
    status: "published",
    ...overrides,
  });

  await db()
    .insert(courses)
    .values([
      course("general-20", "General English 20", {
        lessonsPerWeek: 20,
        minEnglishLevel: "A1",
        minAge: 16,
        description: "Twenty lessons a week.",
      }),
      course("general-30", "General English 30", {
        lessonsPerWeek: 30,
        priceAmountMinor: 33500,
      }),
      course("intensive", "Intensive English", {
        courseType: "intensive_english",
        lessonsPerWeek: 30,
        priceAmountMinor: 36000,
      }),
      course("ielts", "IELTS Preparation", {
        courseType: "ielts_preparation",
        lessonsPerWeek: 25,
        minEnglishLevel: "B1",
        minAge: 17,
        maxWeeks: 12,
        priceAmountMinor: 31000,
      }),
      course("ielts-riyal", "IELTS Preparation (riyal price)", {
        courseType: "ielts_preparation",
        lessonsPerWeek: 25,
        minEnglishLevel: "B1",
        priceAmountMinor: 120000,
        priceCurrency: "SAR",
        enrolmentFeeMinor: 25000,
      }),
      course("business", "Business English", {
        courseType: "business_english",
        minEnglishLevel: "B2",
        priceAmountMinor: 41000,
      }),
      course("junior", "Junior Summer", {
        courseType: "junior_programme",
        lessonsPerWeek: 15,
        minAge: 10,
        maxAge: 17,
        minWeeks: 2,
        maxWeeks: 4,
        priceAmountMinor: 52000,
        enrolmentFeeMinor: 0,
      }),
      course("summer-package", "Summer package", {
        courseType: "general_english",
        minWeeks: 4,
        maxWeeks: 4,
        priceAmountMinor: 90000,
        priceUnit: "per_course",
        enrolmentFeeMinor: 0,
      }),
    ]);

  await db()
    .insert(accommodations)
    .values([
      {
        schoolId: richId,
        name: "Homestay, half board",
        accommodationType: "homestay",
        description: "A private room with a vetted local host family.",
        priceAmountMinor: 19000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        status: "published",
      },
      {
        schoolId: richId,
        name: "Women's residence",
        accommodationType: "student_residence",
        priceAmountMinor: 3200,
        priceCurrency: "GBP",
        priceUnit: "per_night",
        isFemaleOnly: true,
        status: "published",
      },
      {
        schoolId: richId,
        name: "Shared flat, riyal rate",
        accommodationType: "shared_apartment",
        priceAmountMinor: 90000,
        priceCurrency: "SAR",
        priceUnit: "per_week",
        status: "published",
      },
    ]);

  await db()
    .insert(schoolImages)
    .values([
      {
        schoolId: richId,
        url: "/icon.svg",
        alt: "The school's emblem on a dark ground",
        caption: "The emblem",
        position: 0,
      },
      {
        schoolId: richId,
        url: "/apple-icon.png",
        alt: "The app icon, a bridge arch",
        caption: null,
        position: 1,
      },
      {
        schoolId: richId,
        url: "/icon.svg?second",
        alt: "A second view of the emblem",
        caption: null,
        position: 2,
      },
    ]);

  const [bare] = await db()
    .insert(schools)
    .values({
      slug: BARE_SLUG,
      name: "Zz Page Bare School",
      cityId: city.id,
      accreditations: [],
      status: "published",
    })
    .returning({ id: schools.id });
  await db().insert(courses).values({
    schoolId: bare!.id,
    slug: "general",
    name: "General",
    courseType: "general_english",
    minWeeks: 1,
    priceAmountMinor: 20000,
    priceCurrency: "GBP",
    priceUnit: "per_week",
    enrolmentFeeMinor: 0,
    status: "published",
  });

  // A school whose course has a weekly price ladder, a running offer and a
  // checked date: the page must say "From 195 to 295 / week", not "295".
  const [ladder] = await db()
    .insert(schools)
    .values({
      slug: LADDER_SLUG,
      name: "Zz Page Ladder School",
      cityId: city.id,
      accreditations: [],
      status: "published",
    })
    .returning({ id: schools.id });
  const [ladderCourse] = await db()
    .insert(courses)
    .values({
      schoolId: ladder!.id,
      slug: "ladder-20",
      name: "General English 20",
      courseType: "general_english",
      minWeeks: 1,
      priceAmountMinor: 29500,
      priceCurrency: "EUR",
      priceUnit: "per_week",
      enrolmentFeeMinor: 7500,
      priceBasis: "from",
      priceSourceUrl: "https://ladder.example/fees",
      priceCheckedOn: "2026-11-03",
      status: "published",
    })
    .returning({ id: courses.id });
  await db()
    .insert(coursePriceTiers)
    .values([
      { courseId: ladderCourse!.id, fromWeeks: 1, priceMinor: 29500 },
      { courseId: ladderCourse!.id, fromWeeks: 12, priceMinor: 19500 },
    ]);
}
