import { and, asc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";

import type { Actor } from "@/server/auth/context";
import { db, type Database } from "@/server/db/client";
import {
  accommodations,
  cities,
  countries,
  courseIntakes,
  coursePriceTiers,
  courses,
  schoolAccreditations,
  schoolFaqs,
  schools,
  schoolSources,
} from "@/server/db/schema";
import {
  DEMO_SCHOOL_SLUGS,
  type NormalisedCourse,
  type NormalisedSchool,
  type ParsedCatalogue,
  type SkippedRow,
} from "@/server/domain/catalogue-import";
import { forbidden, validationFailed } from "@/server/errors";

export interface ImportOptions {
  /** Without this the run is rolled back at the end: a dry run. */
  apply: boolean;
  /** New rows load as `published`; otherwise as `draft`. */
  publish: boolean;
  archiveDemo: boolean;
  /** Test seam; production use is always the real demo list. */
  demoSlugs?: readonly string[];
  /**
   * Runs inside the import's own transaction, after everything is written and
   * before it commits, and only on an apply. If it throws, the whole import
   * rolls back. The deploy load uses it to record "this file is loaded" so the
   * record and the data commit together or not at all (D-0067).
   */
  afterApplied?: (tx: Tx, report: ImportReport) => Promise<void>;
}

export interface Counts {
  created: number;
  updated: number;
  unchanged: number;
  archived: number;
  removed: number;
}

const emptyCounts = (): Counts => ({
  created: 0,
  updated: 0,
  unchanged: 0,
  archived: 0,
  removed: 0,
});

export interface ImportReport {
  mode: "DRY-RUN" | "APPLIED";
  generatedOn: string | null;
  counts: Record<
    | "schools"
    | "courses"
    | "tiers"
    | "intakes"
    | "accommodations"
    | "accreditations"
    | "faqs"
    | "sources",
    Counts
  >;
  countriesCreated: string[];
  citiesCreated: string[];
  /**
   * Schools earlier imports created (they carry a source URL) that this file no
   * longer lists. They are left exactly as they are, never archived or deleted;
   * a human decides.
   */
  untouchedSchools: string[];
  demoArchived: { schools: number; courses: number; accommodations: number };
  skipped: SkippedRow[];
  warnings: string[];
  /** One line per change, exactly what would be (or was) written. */
  lines: string[];
}

class DryRunRollback extends Error {
  constructor(readonly report: ImportReport) {
    super("dry run: rolled back");
  }
}

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Row = Record<string, unknown>;
type KeyedTable = PgTable & { id: PgColumn; updatedAt?: PgColumn };

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Insert, update (only the columns that differ) or leave alone; counts and logs it. */
async function sync(
  tx: Tx,
  table: unknown,
  existing: Row | undefined,
  desired: Row,
  counts: Counts,
  lines: string[],
  label: string,
): Promise<Row> {
  const t = table as KeyedTable;
  if (!existing) {
    const [created] = await tx.insert(t).values(desired).returning();
    counts.created++;
    lines.push(`CREATE ${label}`);
    return created as Row;
  }
  const changed: Row = {};
  for (const [key, value] of Object.entries(desired)) {
    if (!same(existing[key], value)) changed[key] = value;
  }
  const keys = Object.keys(changed);
  if (keys.length === 0) {
    counts.unchanged++;
    return existing;
  }
  if (t.updatedAt) changed.updatedAt = new Date();
  await tx
    .update(t)
    .set(changed)
    .where(eq(t.id, existing.id as string));
  counts.updated++;
  lines.push(`UPDATE ${label} (${keys.join(", ")})`);
  return { ...existing, ...changed };
}

function courseValues(
  c: NormalisedCourse,
  schoolId: string,
  status: string,
): Row {
  return {
    schoolId,
    slug: c.slug,
    name: c.name,
    courseType: c.courseType,
    lessonsPerWeek: c.lessonsPerWeek,
    hoursPerWeek: c.hoursPerWeek,
    minWeeks: c.minWeeks,
    maxWeeks: c.maxWeeks,
    minAge: c.minAge,
    maxAge: c.maxAge,
    minEnglishLevel: c.minEnglishLevel,
    priceAmountMinor: c.priceAmountMinor,
    priceCurrency: c.priceCurrency,
    priceUnit: c.priceUnit,
    enrolmentFeeMinor: c.enrolmentFeeMinor,
    enrolmentFeePublished: c.enrolmentFeePublished,
    priceBasis: c.priceBasis,
    priceNote: c.priceNote,
    priceSourceUrl: c.priceSourceUrl,
    priceCheckedOn: c.priceCheckedOn,
    priceConfidence: c.priceConfidence,
    promoPriceMinor: c.promoPriceMinor,
    promoEndsOn: c.promoEndsOn,
    promoNote: c.promoNote,
    intakeNote: c.intakeNote,
    requirementsNoteEn: c.requirementsNoteEn,
    requirementsNoteAr: c.requirementsNoteAr,
    requiresPlacementTest: c.requiresPlacementTest,
    requiredDocuments: c.requiredDocuments,
    status,
  };
}

/**
 * Loads a validated catalogue into the database.
 *
 * Everything runs in ONE transaction. A dry run executes the very same writes
 * and then rolls back, so the database's own constraints are exercised without
 * leaving a row. That also means a dry run NEEDS WRITE GRANTS and takes row and
 * table locks while it runs: it is not a read-only check. Run it on a copy (the
 * Neon backup branch), never on the live database, and only then `--apply`. Idempotent: schools upsert by slug, courses by
 * (school, slug), and a second run reports everything `unchanged`.
 *
 * Never deletes a school, course or accommodation (applications.school_id is
 * RESTRICT and shortlists cascade, so a delete would fail or silently destroy
 * saved data). A COURSE or ACCOMMODATION that leaves a school's entry in the
 * file is archived, and the demo schools are archived by their fixed slug
 * list. A SCHOOL that an earlier import created and the file no longer lists is
 * left untouched and named in `untouchedSchools`. Promotion end dates are
 * compared as UTC calendar dates.
 */
export class CatalogueImportService {
  async run(
    actor: Actor,
    parsed: ParsedCatalogue,
    options: ImportOptions,
    database: Database = db(),
  ): Promise<ImportReport> {
    if (actor.kind !== "system") {
      throw forbidden("Only a system caller may import the catalogue.");
    }
    if (parsed.fileProblems.length || parsed.invalid.length) {
      throw validationFailed(
        "The catalogue file has problems; nothing was written.",
        { fileProblems: parsed.fileProblems, invalid: parsed.invalid },
      );
    }

    if (parsed.rows.length === 0) {
      throw validationFailed(
        "The file has no ready rows, so there is nothing to load. Nothing was written.",
      );
    }

    try {
      return await database.transaction(async (tx) => {
        const report = await this.load(tx, parsed, options);
        if (!options.apply) throw new DryRunRollback(report);
        await options.afterApplied?.(tx, report);
        return report;
      });
    } catch (error) {
      if (error instanceof DryRunRollback) return error.report;
      throw error;
    }
  }

  private async load(
    tx: Tx,
    parsed: ParsedCatalogue,
    options: ImportOptions,
  ): Promise<ImportReport> {
    const report: ImportReport = {
      mode: options.apply ? "APPLIED" : "DRY-RUN",
      generatedOn: parsed.generatedOn,
      counts: {
        schools: emptyCounts(),
        courses: emptyCounts(),
        tiers: emptyCounts(),
        intakes: emptyCounts(),
        accommodations: emptyCounts(),
        accreditations: emptyCounts(),
        faqs: emptyCounts(),
        sources: emptyCounts(),
      },
      countriesCreated: [],
      citiesCreated: [],
      untouchedSchools: [],
      demoArchived: { schools: 0, courses: 0, accommodations: 0 },
      skipped: parsed.skipped,
      warnings: parsed.rows.flatMap((r) =>
        r.warnings.map((w) => `${r.slug}: ${w}`),
      ),
      lines: [],
    };
    const status = options.publish ? "published" : "draft";

    await this.syncCountries(tx, parsed, report);
    for (const row of parsed.rows) {
      await this.loadSchool(tx, parsed, row, status, options, report);
    }
    const inFile = new Set(parsed.rows.map((r) => r.slug));
    const demo = new Set(options.demoSlugs ?? DEMO_SCHOOL_SLUGS);
    report.untouchedSchools = (
      await tx
        .select({ slug: schools.slug })
        .from(schools)
        .where(
          and(isNotNull(schools.sourceUrl), ne(schools.status, "archived")),
        )
        .orderBy(schools.slug)
    )
      .map((r) => r.slug)
      .filter((slug) => !inFile.has(slug) && !demo.has(slug));
    if (options.archiveDemo) {
      await this.archiveDemo(
        tx,
        options.demoSlugs ?? DEMO_SCHOOL_SLUGS,
        new Set(parsed.rows.map((r) => r.slug)),
        report,
      );
    }
    return report;
  }

  /**
   * Create countries the file lists and the database lacks; an existing
   * country is never touched. Every country a ready row names must exist or be
   * listed, and that is checked BEFORE the first write.
   */
  private async syncCountries(
    tx: Tx,
    parsed: ParsedCatalogue,
    report: ImportReport,
  ) {
    const existing = new Set(
      (await tx.select({ code: countries.code }).from(countries)).map(
        (c) => c.code,
      ),
    );
    const offered = new Set(parsed.countries.map((c) => c.code));
    const missing = [
      ...new Set(
        parsed.rows
          .filter(
            (r) => !existing.has(r.countryCode) && !offered.has(r.countryCode),
          )
          .map((r) => `${r.countryCode} (${r.slug})`),
      ),
    ];
    if (missing.length) {
      throw validationFailed(
        `country "${missing[0]!.split(" ")[0]}" does not exist and the file does not list it under "countries": ${missing.join(", ")}. Nothing was written.`,
      );
    }
    for (const c of parsed.countries) {
      if (existing.has(c.code)) continue;
      await tx.insert(countries).values(c);
      report.countriesCreated.push(c.code);
      report.lines.push(`CREATE country ${c.code}`);
    }
  }

  private async resolveCity(
    tx: Tx,
    parsed: ParsedCatalogue,
    row: NormalisedSchool,
    report: ImportReport,
  ): Promise<string> {
    const [found] = await tx
      .select({ id: cities.id })
      .from(cities)
      .where(
        and(
          eq(cities.countryCode, row.countryCode),
          eq(cities.slug, row.citySlug),
        ),
      );
    if (found) return found.id;
    const offered = parsed.cities.find(
      (c) => c.countryCode === row.countryCode && c.slug === row.citySlug,
    );
    if (!offered) {
      throw validationFailed(
        `${row.slug}: city "${row.citySlug}" does not exist in country "${row.countryCode}" and the file does not list it under "cities".`,
      );
    }
    const [country] = await tx
      .select({ code: countries.code })
      .from(countries)
      .where(eq(countries.code, row.countryCode));
    if (!country) {
      throw validationFailed(
        `${row.slug}: country "${row.countryCode}" does not exist; seed countries first.`,
      );
    }
    const [created] = await tx
      .insert(cities)
      .values({
        countryCode: offered.countryCode,
        slug: offered.slug,
        nameEn: offered.nameEn,
        nameAr: offered.nameAr,
      })
      .returning({ id: cities.id });
    report.citiesCreated.push(`${offered.countryCode}/${offered.slug}`);
    report.lines.push(`CREATE city ${offered.countryCode}/${offered.slug}`);
    return created!.id;
  }

  private async loadSchool(
    tx: Tx,
    parsed: ParsedCatalogue,
    row: NormalisedSchool,
    status: string,
    options: ImportOptions,
    report: ImportReport,
  ): Promise<void> {
    const { counts, lines } = report;
    const cityId = await this.resolveCity(tx, parsed, row, report);
    const [existing] = await tx
      .select()
      .from(schools)
      .where(eq(schools.slug, row.slug));

    const schoolValues: Row = {
      slug: row.slug,
      name: row.name,
      cityId,
      summary: row.summary,
      description: row.description,
      summaryAr: row.summaryAr,
      descriptionAr: row.descriptionAr,
      websiteUrl: row.websiteUrl,
      yearFounded: row.yearFounded,
      accreditations: row.verifiedAccreditationNames,
      addressText: row.addressText,
      mapUrl: row.mapUrl,
      latitude: row.latitude,
      longitude: row.longitude,
      contactEmail: row.contactEmail,
      contactPhone: row.contactPhone,
      contactNote: row.contactNote,
      sourceUrl: row.sourceUrl,
      checkedOn: row.checkedOn,
      confidence: row.confidence,
      // An existing school keeps its status unless --publish is given, and
      // its partner status is never touched: only an administrator moves it.
      status: existing && !options.publish ? existing.status : status,
    };
    if (!existing) schoolValues.partnerStatus = "public_information";

    const school = (await sync(
      tx,
      schools,
      existing as Row | undefined,
      schoolValues,
      counts.schools,
      lines,
      `school ${row.slug} (${status})`,
    )) as { id: string };

    await this.syncCourses(tx, school.id, row, status, options, report);
    await this.syncAccommodations(tx, school.id, row, status, options, report);
    await this.syncAccreditations(tx, school.id, row, report);
    await this.syncFaqs(tx, school.id, row, report);
    await this.syncSources(tx, school.id, row, report);
  }

  private async syncCourses(
    tx: Tx,
    schoolId: string,
    row: NormalisedSchool,
    status: string,
    options: ImportOptions,
    report: ImportReport,
  ) {
    const { counts, lines } = report;
    const existingRows = await tx
      .select()
      .from(courses)
      .where(eq(courses.schoolId, schoolId));
    const bySlug = new Map(existingRows.map((c) => [c.slug, c]));

    for (const c of row.courses) {
      const existing = bySlug.get(c.slug);
      const course = (await sync(
        tx,
        courses,
        existing as Row | undefined,
        courseValues(
          c,
          schoolId,
          existing && !options.publish ? existing.status : status,
        ),
        counts.courses,
        lines,
        `course ${row.slug}/${c.slug}`,
      )) as { id: string };

      // Tiers: keyed by from_weeks; ones that left the ladder are removed.
      const tierRows = await tx
        .select()
        .from(coursePriceTiers)
        .where(eq(coursePriceTiers.courseId, course.id));
      const wanted = new Set(c.tiers.map((t) => t.fromWeeks));
      for (const t of c.tiers) {
        await sync(
          tx,
          coursePriceTiers,
          tierRows.find((r) => r.fromWeeks === t.fromWeeks) as Row | undefined,
          {
            courseId: course.id,
            fromWeeks: t.fromWeeks,
            priceMinor: t.priceMinor,
          },
          counts.tiers,
          lines,
          `tier ${row.slug}/${c.slug} from week ${t.fromWeeks}`,
        );
      }
      for (const stale of tierRows.filter((r) => !wanted.has(r.fromWeeks))) {
        await tx
          .delete(coursePriceTiers)
          .where(eq(coursePriceTiers.id, stale.id));
        counts.tiers.removed++;
        lines.push(
          `REMOVE tier ${row.slug}/${c.slug} from week ${stale.fromWeeks}`,
        );
      }

      // Intakes: keyed by start date.
      const intakeRows = await tx
        .select()
        .from(courseIntakes)
        .where(eq(courseIntakes.courseId, course.id));
      const wantedStarts = new Set(c.intakes.map((i) => i.startsOn));
      for (const i of c.intakes) {
        await sync(
          tx,
          courseIntakes,
          intakeRows.find((r) => r.startsOn === i.startsOn) as Row | undefined,
          { courseId: course.id, ...i },
          counts.intakes,
          lines,
          `intake ${row.slug}/${c.slug} ${i.startsOn}`,
        );
      }
      for (const stale of intakeRows.filter(
        (r) => !wantedStarts.has(r.startsOn),
      )) {
        await tx.delete(courseIntakes).where(eq(courseIntakes.id, stale.id));
        counts.intakes.removed++;
        lines.push(`REMOVE intake ${row.slug}/${c.slug} ${stale.startsOn}`);
      }
    }

    // A course that left the file is archived, never deleted.
    const keep = new Set(row.courses.map((c) => c.slug));
    for (const gone of existingRows.filter(
      (c) => !keep.has(c.slug) && c.status !== "archived",
    )) {
      await tx
        .update(courses)
        .set({ status: "archived", updatedAt: new Date() })
        .where(eq(courses.id, gone.id));
      counts.courses.archived++;
      lines.push(`ARCHIVE course ${row.slug}/${gone.slug} (left the file)`);
    }
  }

  private async syncAccommodations(
    tx: Tx,
    schoolId: string,
    row: NormalisedSchool,
    status: string,
    options: ImportOptions,
    report: ImportReport,
  ) {
    const { counts, lines } = report;
    const existingRows = await tx
      .select()
      .from(accommodations)
      .where(eq(accommodations.schoolId, schoolId));
    const byName = new Map(existingRows.map((a) => [a.name, a]));
    for (const a of row.accommodations) {
      const existing = byName.get(a.name);
      await sync(
        tx,
        accommodations,
        existing as Row | undefined,
        {
          schoolId,
          name: a.name,
          accommodationType: a.accommodationType,
          priceAmountMinor: a.priceAmountMinor,
          priceCurrency: a.priceCurrency,
          priceUnit: a.priceUnit,
          isFemaleOnly: a.isFemaleOnly,
          isMaleOnly: a.isMaleOnly,
          priceBasis: a.priceBasis,
          priceNote: a.priceNote,
          priceSourceUrl: a.priceSourceUrl,
          priceCheckedOn: a.priceCheckedOn,
          priceConfidence: a.priceConfidence,
          status: existing && !options.publish ? existing.status : status,
        },
        counts.accommodations,
        lines,
        `accommodation ${row.slug}/${a.name}`,
      );
    }
    const keep = new Set(row.accommodations.map((a) => a.name));
    for (const gone of existingRows.filter(
      (a) => !keep.has(a.name) && a.status !== "archived",
    )) {
      await tx
        .update(accommodations)
        .set({ status: "archived", updatedAt: new Date() })
        .where(eq(accommodations.id, gone.id));
      counts.accommodations.archived++;
      lines.push(
        `ARCHIVE accommodation ${row.slug}/${gone.name} (left the file)`,
      );
    }
  }

  private async syncAccreditations(
    tx: Tx,
    schoolId: string,
    row: NormalisedSchool,
    report: ImportReport,
  ) {
    const { counts, lines } = report;
    const rows = await tx
      .select()
      .from(schoolAccreditations)
      .where(eq(schoolAccreditations.schoolId, schoolId));
    for (const a of row.accreditations) {
      await sync(
        tx,
        schoolAccreditations,
        rows.find((r) => r.body === a.body && r.kind === a.kind) as
          Row | undefined,
        { schoolId, ...a },
        counts.accreditations,
        lines,
        `accreditation ${row.slug}/${a.body} [${a.kind}]`,
      );
    }
    const keep = new Set(
      row.accreditations.map((a) => `${a.body}\u0000${a.kind}`),
    );
    for (const stale of rows.filter(
      (r) => !keep.has(`${r.body}\u0000${r.kind}`),
    )) {
      await tx
        .delete(schoolAccreditations)
        .where(eq(schoolAccreditations.id, stale.id));
      counts.accreditations.removed++;
      lines.push(
        `REMOVE accreditation ${row.slug}/${stale.body} [${stale.kind}]`,
      );
    }
  }

  private async syncFaqs(
    tx: Tx,
    schoolId: string,
    row: NormalisedSchool,
    report: ImportReport,
  ) {
    const { counts, lines } = report;
    const rows = await tx
      .select()
      .from(schoolFaqs)
      .where(eq(schoolFaqs.schoolId, schoolId))
      .orderBy(asc(schoolFaqs.position));
    for (const f of row.faqs) {
      await sync(
        tx,
        schoolFaqs,
        rows.find((r) => r.questionEn === f.questionEn) as Row | undefined,
        { schoolId, ...f },
        counts.faqs,
        lines,
        `faq ${row.slug}/"${f.questionEn}"`,
      );
    }
    const keep = new Set(row.faqs.map((f) => f.questionEn));
    for (const stale of rows.filter((r) => !keep.has(r.questionEn))) {
      await tx.delete(schoolFaqs).where(eq(schoolFaqs.id, stale.id));
      counts.faqs.removed++;
      lines.push(`REMOVE faq ${row.slug}/"${stale.questionEn}"`);
    }
  }

  private async syncSources(
    tx: Tx,
    schoolId: string,
    row: NormalisedSchool,
    report: ImportReport,
  ) {
    const { counts, lines } = report;
    const rows = await tx
      .select()
      .from(schoolSources)
      .where(eq(schoolSources.schoolId, schoolId));
    for (const s of row.sources) {
      await sync(
        tx,
        schoolSources,
        rows.find((r) => r.url === s.url) as Row | undefined,
        { schoolId, ...s },
        counts.sources,
        lines,
        `source ${row.slug} ${s.url}`,
      );
    }
    const keep = new Set(row.sources.map((s) => s.url));
    for (const stale of rows.filter((r) => !keep.has(r.url))) {
      await tx.delete(schoolSources).where(eq(schoolSources.id, stale.id));
      counts.sources.removed++;
      lines.push(`REMOVE source ${row.slug} ${stale.url}`);
    }
  }

  /** Archive (never delete) the demo schools, their courses and accommodation. */
  private async archiveDemo(
    tx: Tx,
    demoSlugs: readonly string[],
    loading: ReadonlySet<string>,
    report: ImportReport,
  ) {
    const slugs = demoSlugs.filter((s) => !loading.has(s));
    if (slugs.length === 0) return;
    const targets = await tx
      .select({ id: schools.id, slug: schools.slug })
      .from(schools)
      .where(
        and(inArray(schools.slug, [...slugs]), ne(schools.status, "archived")),
      );
    if (targets.length === 0) return;
    const ids = targets.map((t) => t.id);
    const now = new Date();
    const archivedCourses = await tx
      .update(courses)
      .set({ status: "archived", updatedAt: now })
      .where(
        and(inArray(courses.schoolId, ids), ne(courses.status, "archived")),
      )
      .returning({ id: courses.id });
    const archivedAccommodations = await tx
      .update(accommodations)
      .set({ status: "archived", updatedAt: now })
      .where(
        and(
          inArray(accommodations.schoolId, ids),
          ne(accommodations.status, "archived"),
        ),
      )
      .returning({ id: accommodations.id });
    await tx
      .update(schools)
      .set({ status: "archived", updatedAt: now })
      .where(inArray(schools.id, ids));
    report.demoArchived = {
      schools: targets.length,
      courses: archivedCourses.length,
      accommodations: archivedAccommodations.length,
    };
    report.counts.schools.archived += targets.length;
    for (const t of targets) report.lines.push(`ARCHIVE demo school ${t.slug}`);
  }
}
