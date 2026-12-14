import { and, asc, countDistinct, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { requireUser, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  cities,
  countries,
  courses,
  schools,
  shortlistItems,
} from "@/server/db/schema";
import { cityNameAr } from "@/server/domain/city-names-ar";
import type { PriceBasis } from "@/server/domain/catalogue";
import type { PublicationStatus } from "@/server/domain/enums";
import { canKeepShortlist } from "@/server/domain/shortlist";
import { notFound, validationFailed } from "@/server/errors";
import {
  lowestPerCurrencyAndUnit,
  SchoolSearchService,
} from "./school-search.service";
import type {
  SchoolPriceEntry,
  SchoolSearchResult,
} from "./school-search.types";
import { courseLowMinor } from "./course-price-sql";

const PUBLISHED = "published" satisfies PublicationStatus;

export interface ShortlistEntry {
  id: string;
  note: string | null;
  addedAt: Date;
  school: {
    id: string;
    slug: string;
    name: string;
    /** `archived` or `draft`: the school is no longer listed; the saved row is kept. */
    status: PublicationStatus;
    cityNameEn: string;
    /** Null where the catalogue has no Arabic name yet. */
    cityNameAr: string | null;
    countryNameEn: string;
    countryNameAr: string | null;
    coverImageUrl: string | null;
    coverImageAlt: string | null;
  };
  /** Set when a specific course was saved rather than the school. */
  course: { id: string; slug: string; name: string } | null;
  /** Lowest published price per currency, same rule as search. */
  prices: SchoolPriceEntry[];
}

const addSchema = z
  .object({
    schoolId: z.uuid(),
    courseId: z.uuid().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

/**
 * Schools a user has saved while comparing options.
 *
 * Every method takes an `Actor` and scopes to that actor's own rows. A
 * shortlist is not sensitive in the way a passport scan is, but it is still
 * somebody's private list of choices, and "whose list is this?" is answered
 * here rather than trusted from a request body.
 */
export class ShortlistService {
  async list(actor: Actor): Promise<ShortlistEntry[]> {
    const user = requireUser(actor);

    const rows = await db()
      .select({
        id: shortlistItems.id,
        note: shortlistItems.note,
        addedAt: shortlistItems.createdAt,
        schoolId: schools.id,
        schoolSlug: schools.slug,
        schoolName: schools.name,
        schoolStatus: schools.status,
        coverImageUrl: schools.coverImageUrl,
        coverImageAlt: schools.coverImageAlt,
        cityNameEn: cities.nameEn,
        citySlug: cities.slug,
        cityNameAr: cities.nameAr,
        countryNameEn: countries.nameEn,
        countryNameAr: countries.nameAr,
        courseId: courses.id,
        courseSlug: courses.slug,
        courseName: courses.name,
      })
      .from(shortlistItems)
      .innerJoin(schools, eq(schools.id, shortlistItems.schoolId))
      .innerJoin(cities, eq(cities.id, schools.cityId))
      .innerJoin(countries, eq(countries.code, cities.countryCode))
      // LEFT: a shortlist entry may name no course at all.
      .leftJoin(courses, eq(courses.id, shortlistItems.courseId))
      .where(eq(shortlistItems.userId, user.userId))
      .orderBy(asc(shortlistItems.createdAt), asc(shortlistItems.id));

    if (rows.length === 0) return [];

    const priceRows = await db()
      .select({
        schoolId: courses.schoolId,
        currency: courses.priceCurrency,
        priceUnit: courses.priceUnit,
        // The cheapest rate (ladder minimum), like search and the school page.
        amount: courseLowMinor,
        basis: courses.priceBasis,
      })
      .from(courses)
      .where(
        and(
          eq(courses.status, PUBLISHED),
          inArray(
            courses.schoolId,
            rows.map((r) => r.schoolId),
          ),
        ),
      );

    // Lowest per currency and unit, never across them: the same rule, and the
    // same function, as search and the school page.
    const pricesBySchool = new Map<string, typeof priceRows>();
    for (const row of priceRows) {
      pricesBySchool.set(row.schoolId, [
        ...(pricesBySchool.get(row.schoolId) ?? []),
        row,
      ]);
    }

    return rows.map((row) => ({
      id: row.id,
      note: row.note,
      addedAt: row.addedAt,
      school: {
        id: row.schoolId,
        slug: row.schoolSlug,
        name: row.schoolName,
        status: row.schoolStatus,
        cityNameEn: row.cityNameEn,
        cityNameAr: cityNameAr(row.citySlug, row.cityNameAr),
        countryNameEn: row.countryNameEn,
        countryNameAr: row.countryNameAr,
        coverImageUrl: row.coverImageUrl,
        coverImageAlt: row.coverImageAlt,
      },
      course: row.courseId
        ? {
            id: row.courseId,
            slug: row.courseSlug ?? "",
            name: row.courseName ?? "",
          }
        : null,
      // No price line for a school that is no longer listed.
      prices: lowestPerCurrencyAndUnit(
        (row.schoolStatus === PUBLISHED
          ? (pricesBySchool.get(row.schoolId) ?? [])
          : []
        ).map((price) => ({
          priceCurrency: price.currency,
          priceUnit: price.priceUnit,
          priceAmountMinor: price.amount,
          priceBasis: price.basis as PriceBasis | null,
        })),
      ),
    }));
  }

  /**
   * Save a school, optionally a specific course.
   *
   * Idempotent: saving the same thing twice is a no-op rather than an error.
   * A unique constraint with `NULLS NOT DISTINCT` backs this in the database,
   * so two concurrent requests cannot both insert.
   */
  async add(actor: Actor, params: unknown): Promise<void> {
    const user = requireUser(actor);
    const parsed = this.parse(addSchema, params);

    const [school] = await db()
      .select({ id: schools.id })
      .from(schools)
      .where(
        and(eq(schools.id, parsed.schoolId), eq(schools.status, PUBLISHED)),
      )
      .limit(1);

    // An unpublished school is not savable, and says "not found" rather than
    // "not published" so the shortlist cannot be used to probe for drafts.
    if (!school) throw notFound("School not found.");

    if (parsed.courseId) {
      const [course] = await db()
        .select({ id: courses.id })
        .from(courses)
        .where(
          and(
            eq(courses.id, parsed.courseId),
            eq(courses.schoolId, parsed.schoolId),
            eq(courses.status, PUBLISHED),
          ),
        )
        .limit(1);

      // Rejecting a course that belongs to a different school stops a
      // shortlist row claiming a pairing that does not exist.
      if (!course) throw notFound("Course not found at that school.");
    }

    await db()
      .insert(shortlistItems)
      .values({
        userId: user.userId,
        schoolId: parsed.schoolId,
        courseId: parsed.courseId ?? null,
        note: parsed.note ?? null,
      })
      .onConflictDoNothing();
  }

  /** Remove one entry. Scoped to the actor's own rows. */
  async remove(actor: Actor, shortlistItemId: string): Promise<void> {
    const user = requireUser(actor);

    if (!z.uuid().safeParse(shortlistItemId).success) {
      throw validationFailed("Invalid shortlist item.");
    }

    // The `userId` in the WHERE clause is the authorisation check: another
    // user's id simply matches no row, so this cannot delete their entry.
    await db()
      .delete(shortlistItems)
      .where(
        and(
          eq(shortlistItems.id, shortlistItemId),
          eq(shortlistItems.userId, user.userId),
        ),
      );
  }

  /**
   * The actor's saved schools, side by side: one entry per school (a school
   * saved for two different courses appears once), in the order first saved,
   * in the same shape the search returns.
   *
   * Built by `SchoolSearchService.byIds`, so a column here is the same object
   * as the card that led to it, and follows the same visibility rule: a saved
   * school that has since been unpublished drops out of the comparison
   * rather than showing stale facts.
   */
  async compare(actor: Actor): Promise<SchoolSearchResult[]> {
    const user = requireUser(actor);

    const rows = await db()
      .select({ schoolId: shortlistItems.schoolId })
      .from(shortlistItems)
      .where(eq(shortlistItems.userId, user.userId))
      .orderBy(asc(shortlistItems.createdAt), asc(shortlistItems.id));

    const schoolIds = [...new Set(rows.map((row) => row.schoolId))];
    return new SchoolSearchService().byIds(actor, schoolIds);
  }

  /**
   * How many schools the actor has saved, counted the way the comparison page
   * shows them: one per school (saved for two courses is one), and only
   * schools that are still published. One indexed count, for the header.
   *
   * Zero, without touching the database, for a visitor and for the account
   * types the site offers no shortlist to (`SHORTLIST_ROLES`, a presentation
   * rule: the other methods here do not enforce it).
   */
  async countSavedSchools(actor: Actor): Promise<number> {
    if (actor.kind !== "user" || !canKeepShortlist(actor.role)) return 0;

    const [row] = await db()
      .select({ saved: countDistinct(shortlistItems.schoolId) })
      .from(shortlistItems)
      .innerJoin(schools, eq(schools.id, shortlistItems.schoolId))
      .where(
        and(
          eq(shortlistItems.userId, actor.userId),
          eq(schools.status, PUBLISHED),
        ),
      );
    return Number(row?.saved ?? 0);
  }

  /** Whether this actor has already saved a given school. */
  async contains(actor: Actor, schoolId: string): Promise<boolean> {
    if (actor.kind !== "user") return false;

    const rows = await db()
      .select({ id: shortlistItems.id })
      .from(shortlistItems)
      .where(
        and(
          eq(shortlistItems.userId, actor.userId),
          eq(shortlistItems.schoolId, schoolId),
        ),
      )
      .limit(1);

    return rows.length > 0;
  }

  private parse<T extends z.ZodType>(schema: T, params: unknown): z.infer<T> {
    const result = schema.safeParse(params);
    if (result.success) return result.data;
    throw validationFailed(
      result.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; "),
    );
  }
}
