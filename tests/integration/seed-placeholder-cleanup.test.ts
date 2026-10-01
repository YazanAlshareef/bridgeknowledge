import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { eq, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import { cities, countries, schoolImages, schools } from "@/server/db/schema";

/**
 * The seed used to give every school a grey "PLACEHOLDER" cover and gallery, so
 * every card led with an unfinished-looking slab and hid the designed city
 * tile. The data is fixed, not the card: the seed stops writing them, and a
 * data-only migration clears them from databases already seeded.
 */

const MIGRATION = readFileSync(
  "drizzle/0008_remove_seed_placeholder_images.sql",
  "utf8",
);

const COUNTRY = "xq";
const ids = {
  city: randomUUID(),
  seeded: randomUUID(),
  real: randomUUID(),
  bare: randomUUID(),
};

async function runMigration() {
  // drizzle separates statements with this marker; run each on its own.
  for (const statement of MIGRATION.split("--> statement-breakpoint")) {
    if (statement.trim()) await db().execute(sql.raw(statement));
  }
}

beforeAll(async () => {
  await db().insert(countries).values({
    code: COUNTRY,
    nameEn: "BK Cleanup Country",
    slug: "bk-cleanup-country",
    isStudyDestination: true,
  });
  await db().insert(cities).values({
    id: ids.city,
    countryCode: COUNTRY,
    nameEn: "BK Cleanup City",
    slug: "bk-cleanup-city",
  });
  await db()
    .insert(schools)
    .values([
      {
        id: ids.seeded,
        slug: "bk-cleanup-seeded",
        name: "BK Cleanup Seeded",
        cityId: ids.city,
        status: "published",
        coverImageUrl: "/seed/placeholder-campus.svg",
        coverImageAlt: "Placeholder image standing in for a photograph.",
      },
      {
        id: ids.real,
        slug: "bk-cleanup-real",
        name: "BK Cleanup Real",
        cityId: ids.city,
        status: "published",
        coverImageUrl: "https://photos.example.test/real.jpg",
        coverImageAlt: "A real photograph of the school's entrance.",
      },
      {
        id: ids.bare,
        slug: "bk-cleanup-bare",
        name: "BK Cleanup Bare",
        cityId: ids.city,
        status: "published",
      },
    ]);
  await db()
    .insert(schoolImages)
    .values([
      {
        schoolId: ids.seeded,
        url: "/seed/placeholder-classroom.svg",
        alt: "Placeholder",
        position: 0,
      },
      {
        schoolId: ids.real,
        url: "/seed/placeholder-city.svg",
        alt: "Placeholder",
        position: 0,
      },
      {
        schoolId: ids.real,
        url: "https://photos.example.test/classroom.jpg",
        alt: "A real classroom.",
        position: 1,
      },
    ]);
});

afterAll(async () => {
  const all = [ids.seeded, ids.real, ids.bare];
  for (const id of all) {
    await db().delete(schoolImages).where(eq(schoolImages.schoolId, id));
    await db().delete(schools).where(eq(schools.id, id));
  }
  await db().delete(cities).where(eq(cities.id, ids.city));
  await db().delete(countries).where(eq(countries.code, COUNTRY));
});

describe("the placeholder-clearing migration", () => {
  it("nulls a placeholder cover (url and alt together) and keeps a real one", async () => {
    await runMigration();
    const rows = await db()
      .select({
        id: schools.id,
        url: schools.coverImageUrl,
        alt: schools.coverImageAlt,
      })
      .from(schools)
      .where(like(schools.slug, "bk-cleanup-%"));
    const by = (id: string) => rows.find((row) => row.id === id)!;

    expect(by(ids.seeded)).toMatchObject({ url: null, alt: null });
    expect(by(ids.real).url).toBe("https://photos.example.test/real.jpg");
    expect(by(ids.real).alt).toBe(
      "A real photograph of the school's entrance.",
    );
    expect(by(ids.bare)).toMatchObject({ url: null, alt: null });
  });

  it("deletes placeholder gallery rows and keeps real ones", async () => {
    const rows = await db()
      .select({ schoolId: schoolImages.schoolId, url: schoolImages.url })
      .from(schoolImages)
      .where(like(schoolImages.url, "%"));
    const ours = rows.filter((r) =>
      ([ids.seeded, ids.real] as string[]).includes(r.schoolId),
    );
    expect(ours).toEqual([
      {
        schoolId: ids.real,
        url: "https://photos.example.test/classroom.jpg",
      },
    ]);
  });

  it("is idempotent: a second run changes nothing and does not fail", async () => {
    await runMigration();
    await runMigration();
    const [real] = await db()
      .select({ url: schools.coverImageUrl })
      .from(schools)
      .where(eq(schools.id, ids.real));
    expect(real!.url).toBe("https://photos.example.test/real.jpg");
  });

  it("touches only the /seed/placeholder- paths (a LIKE, not a wipe)", () => {
    expect(MIGRATION).toMatch(/LIKE '\/seed\/placeholder-%'/i);
    expect(MIGRATION).not.toMatch(/DELETE FROM "school_images";/i);
  });
});

describe("the seeded catalogue", () => {
  it("has no school with a placeholder cover or gallery image", async () => {
    // The seed no longer writes them and the migration cleared older
    // databases, so no school (seeded or fixture) carries one: a card then
    // shows the designed city tile rather than a grey slab.
    const covers = await db()
      .select({ slug: schools.slug })
      .from(schools)
      .where(like(schools.coverImageUrl, "/seed/placeholder-%"));
    expect(covers).toEqual([]);
    const gallery = await db()
      .select({ url: schoolImages.url })
      .from(schoolImages)
      .where(like(schoolImages.url, "/seed/placeholder-%"));
    // Our own fixture row for the real school was removed by the migration.
    expect(gallery).toEqual([]);
  });

  it("is not written by the seed script any more", () => {
    const seed = readFileSync("scripts/seed-catalogue.ts", "utf8");
    expect(seed).not.toMatch(/placeholder-(campus|classroom|residence|city)/);
    expect(seed).not.toMatch(/coverImageUrl/);
    expect(seed).not.toMatch(/schoolImages/);
  });
});
