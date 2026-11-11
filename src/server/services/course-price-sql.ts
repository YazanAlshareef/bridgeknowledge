import { sql } from "drizzle-orm";

import { coursePriceTiers, courses } from "@/server/db/schema";

/**
 * What a course costs "from" and "up to", in minor units, as SQL.
 *
 * A course's stored `price_amount_minor` is its LIST price (the top of its
 * ladder, e.g. the 1-week rate). When it has a price ladder the cheapest rate
 * is the ladder's minimum and the dearest is its maximum. The header, the card,
 * the price filter and the price sort must all use the same figures, or the
 * header says "From 290" while the course card says "From 260 to 290" (real-data
 * QA, items 1 and 2). A course with no ladder is its list price, both ways.
 *
 * Both fragments refer to `courses` and correlate to its row, so they work
 * inside any query or EXISTS that selects from `courses`.
 */
const ladderMin = sql`(select min(${coursePriceTiers.priceMinor}) from ${coursePriceTiers} where ${coursePriceTiers.courseId} = ${courses.id})`;
const ladderMax = sql`(select max(${coursePriceTiers.priceMinor}) from ${coursePriceTiers} where ${coursePriceTiers.courseId} = ${courses.id})`;

/** The cheapest rate the course publishes: its ladder minimum, else its price. */
export const courseLowMinor = sql<number>`least(${courses.priceAmountMinor}, coalesce(${ladderMin}, ${courses.priceAmountMinor}))`;

/** The dearest rate the course publishes: its ladder maximum or its price, whichever is higher. */
export const courseHighMinor = sql<number>`greatest(${courses.priceAmountMinor}, coalesce(${ladderMax}, ${courses.priceAmountMinor}))`;
