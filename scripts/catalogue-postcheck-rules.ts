/**
 * What "the catalogue load went wrong" means, as pure rules over facts the
 * post-check script reads from the database (SELECT only). Kept apart from the
 * script so every rule is unit-tested without a database.
 */
import { denylistReason } from "@/server/domain/catalogue-import";

export interface PostcheckFacts {
  publishedSchools: number;
  draftSchools: number;
  archivedSchools: number;
  /** Slugs of published schools with no `checked_on`. */
  publishedWithoutCheckedOn: string[];
  /** Slugs of published schools with no `source_url`. */
  publishedWithoutSource: string[];
  /** Published schools with no published course (search never lists them). */
  publishedWithoutPublishedCourse: string[];
  /** Non-archived schools on the import denylist (slug, name or host). */
  denylisted: { slug: string; reason: string }[];
  /** Demo schools that are still published. */
  demoStillPublished: string[];
  /** `school/course` of published courses with no `price_basis`. */
  publishedCoursesWithoutBasis: string[];
  /** `school/course` of published courses priced 'from'/'estimate' with no ladder. */
  fromOrEstimateWithoutLadder: string[];
  /** `school/course` where the fee is flagged not published but is not 0. */
  unpublishedFeeMismatch: string[];
  /** Information only: courses whose enrolment fee the school did not publish. */
  coursesWithUnpublishedFee: number;
  /** Information only: published courses whose school published a fee of 0. */
  coursesWithPublishedZeroFee: number;
  /** Imported schools (they have a checked date) whose partner_status is not `public_information`. */
  importedNotPublicInformation: string[];
  /** Published courses of demo schools that are archived. */
  demoCoursesStillPublished: number;
  /** Published accommodation of demo schools that are archived. */
  demoAccommodationsStillPublished: number;
}

export interface PostcheckResult {
  violations: string[];
  warnings: string[];
  summary: string[];
}

const SHOWN = 10;

function listed(items: readonly string[]): string {
  const shown = items.slice(0, SHOWN).join(", ");
  return items.length > SHOWN
    ? `${shown}, and ${items.length - SHOWN} more`
    : shown;
}

/** Non-archived schools whose slug, name or website host is on the denylist. */
export function denylistHits(
  rows: readonly {
    slug: string;
    name: string;
    websiteUrl: string | null;
  }[],
): { slug: string; reason: string }[] {
  return rows.flatMap((row) => {
    const reason = denylistReason({
      slug: row.slug,
      name: row.name,
      websiteUrl: row.websiteUrl,
    });
    return reason ? [{ slug: row.slug, reason }] : [];
  });
}

export function evaluatePostcheck(
  facts: PostcheckFacts,
  options: {
    expectDemoArchived: boolean;
    /** The file's ready-row count: how many schools the load should have published. */
    expectedPublished?: number;
  },
): PostcheckResult {
  const violations: string[] = [];
  const warnings: string[] = [];

  if (facts.publishedSchools === 0) {
    violations.push("There is no published school after the load.");
  }
  const lists: [string[], string][] = [
    [
      facts.publishedWithoutCheckedOn,
      "published school(s) without a checked date",
    ],
    [facts.publishedWithoutSource, "published school(s) without a source"],
    [
      facts.publishedWithoutPublishedCourse,
      "published school(s) with no published course",
    ],
    [
      facts.publishedCoursesWithoutBasis,
      "published course(s) without a price basis",
    ],
    [
      facts.unpublishedFeeMismatch,
      "course(s) flagged enrolment fee not published but with a fee other than 0",
    ],
  ];
  for (const [items, what] of lists) {
    if (items.length > 0) {
      violations.push(`${items.length} ${what}: ${listed(items)}`);
    }
  }
  if (facts.denylisted.length > 0) {
    violations.push(
      `${facts.denylisted.length} school(s) on the import denylist are present: ${listed(
        facts.denylisted.map((d) => `${d.slug} (${d.reason})`),
      )}`,
    );
  }
  if (options.expectDemoArchived && facts.demoStillPublished.length > 0) {
    violations.push(
      `${facts.demoStillPublished.length} demo school(s) are still published: ${listed(facts.demoStillPublished)}`,
    );
  }
  const expected = options.expectedPublished;
  if (expected !== undefined) {
    if (expected <= 0) {
      violations.push(
        `The expected number of published schools is ${expected}: the file has nothing to load.`,
      );
    } else if (facts.publishedSchools < expected) {
      violations.push(
        `${facts.publishedSchools} school(s) are published but the file's ready rows are ${expected}.`,
      );
    } else if (facts.publishedSchools > expected) {
      warnings.push(
        `${facts.publishedSchools} school(s) are published, more than the file's ${expected} ready rows (others were published before).`,
      );
    }
  }
  if (facts.importedNotPublicInformation.length > 0) {
    violations.push(
      `${facts.importedNotPublicInformation.length} imported school(s) whose partner status is not public information (the load never sets one): ${listed(facts.importedNotPublicInformation)}`,
    );
  }
  if (
    facts.demoCoursesStillPublished > 0 ||
    facts.demoAccommodationsStillPublished > 0
  ) {
    warnings.push(
      `Archived demo schools still have ${facts.demoCoursesStillPublished} published course(s) and ${facts.demoAccommodationsStillPublished} published accommodation row(s); they are hidden with their school.`,
    );
  }
  if (facts.fromOrEstimateWithoutLadder.length > 0) {
    warnings.push(
      `${facts.fromOrEstimateWithoutLadder.length} course(s) priced 'from'/'estimate' with no price ladder: their quotes are indicative and the school confirms the total: ${listed(facts.fromOrEstimateWithoutLadder)}`,
    );
  }

  const summary = [
    `Published schools: ${facts.publishedSchools}`,
    `Draft schools: ${facts.draftSchools}`,
    `Archived schools: ${facts.archivedSchools}`,
    `Courses with an unpublished enrolment fee (quotes indicative): ${facts.coursesWithUnpublishedFee}`,
    `Courses whose enrolment fee the school published as 0: ${facts.coursesWithPublishedZeroFee}`,
    `Demo schools still published: ${facts.demoStillPublished.length}`,
    `Archived demo schools' published courses: ${facts.demoCoursesStillPublished}`,
    `Archived demo schools' published accommodation: ${facts.demoAccommodationsStillPublished}`,
  ];
  return { violations, warnings, summary };
}
