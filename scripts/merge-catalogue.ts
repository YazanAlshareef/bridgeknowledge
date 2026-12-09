/**
 * Merge the five catalogue research batches into one reviewed dataset.
 *
 *   pnpm catalogue:merge --out <path> [--about-stories]
 *
 * There is no default output path: the committed data/catalogue/schools.merged.json
 * is only ever replaced by naming it, because a changed file is a new fingerprint
 * and the next load (D-0067) re-applies the whole file. `--about-stories` also
 * folds data/catalogue/about-stories/batch-*.json into the rows (descriptionEn,
 * descriptionAr and the three fields that say where they come from).
 *
 * Reads only committed files under data/catalogue/ (no network, no database):
 *
 *   sources/MANIFEST.json       which branch and commit each batch came from
 *   sources/schools.*.json      the batches, byte-identical to their branches
 *   merge-overrides.json        documented, per-school status decisions
 *
 * What it does to a row:
 *
 *   - keeps every original field exactly as the batch wrote it (no fact is
 *     rewritten, rounded, converted or "fixed");
 *   - adds `id`, `provenance`, `accreditationEntries` (the same accreditation
 *     facts, typed claim | verified | registration), `issues`, `loadStatus`
 *     and `loadStatusReason`.
 *
 * A row that fails validation is kept and set to `needs-review` with the
 * reason. Nothing is dropped.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import {
  blockedReason,
  collectIssues,
  hasPricedVerifiedCourse,
  RANKING_WORDS,
  validateDataset,
  type Issue,
  type LoadStatus,
} from "./validate-catalogue";
import { parseCatalogueFile, slugify } from "@/server/domain/catalogue-import";

type Loose = Record<string, unknown>;

export interface SourceInput {
  key: string;
  branch: string;
  commit: string;
  /** Path of the file on its own branch, e.g. data/catalogue/schools.a.json. */
  originalPath: string;
  json: { schools: Loose[] };
}

export interface Override {
  loadStatus: LoadStatus;
  reason: string;
  source: string;
}

/**
 * Documented corrections kept apart from the batches (data/catalogue/merge-fixes.json).
 * Each names a school, says what it adds and why, and the merge throws if it
 * does not apply exactly, so a stale or mistyped fix cannot pass silently.
 */
export interface Fixes {
  /** Length tiers copied from the course's own price text. Every amount must appear in that text. */
  courseTiers: {
    slug: string;
    title: string;
    tiers: { weeks: string; priceMinor: number }[];
  }[];
  /**
   * Fields set on (or text appended to) a named course, or every course of a school with title "*".
   * A field that already holds a value may be replaced only if the fix names that value in `expect`.
   */
  courseFields: {
    slug: string;
    title: string;
    set?: Record<string, unknown>;
    expect?: Record<string, unknown>;
    append?: Record<string, string>;
    evidence: string;
    checkedOn: string;
  }[];
  /** The same guarded field fixes for a named accommodation item (or "*" for every item of a school). */
  accommodationFields: {
    slug: string;
    name: string;
    set?: Record<string, unknown>;
    expect?: Record<string, unknown>;
    append?: Record<string, string>;
    evidence: string;
    checkedOn: string;
  }[];
  /** The same guarded field fixes for the school's own row (for example `summaryEn`). */
  rowFields: {
    slug: string;
    set?: Record<string, unknown>;
    expect?: Record<string, unknown>;
    append?: Record<string, string>;
    evidence: string;
    checkedOn: string;
  }[];
  /** An http address replaced by its https form, only where https was seen to answer. */
  urlUpgrades: {
    slug: string;
    was: string;
    now: string;
    evidence: string;
    checkedOn: string;
  }[];
  /** The page where a source-less accreditation entry is stated, or a downgrade to a claim. */
  accreditationSources: {
    slug: string;
    body: string;
    sourceUrl: string;
    evidence: string;
    checkedOn: string;
    kind?: "claim";
  }[];
}

const NO_FIXES: Fixes = {
  courseTiers: [],
  accreditationSources: [],
  urlUpgrades: [],
  courseFields: [],
  accommodationFields: [],
  rowFields: [],
};

export interface AccreditationEntry {
  kind: "claim" | "verified" | "registration";
  body: string;
  sourceUrl: string | null;
  checkedOn: string | null;
  registerUrl: string | null;
  registerShows: string | null;
  claimText: string | null;
  /** A register's own number for the school (CRICOS provider code), when there is one. */
  registrationNumber: string | null;
  confidence: "VERIFIED" | "UNVERIFIED" | "REPORTED";
  /** Which field of the original row this came from. */
  origin: string;
}

export interface MergeResult {
  rows: Loose[];
  skipped: { slug: string; source: string; reason: string }[];
}

// ---------------------------------------------------------------------------
// Accreditation typing
// ---------------------------------------------------------------------------

const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() !== "" ? v : null;
const rec = (v: unknown): Loose =>
  v && typeof v === "object" ? (v as Loose) : {};
const list = (v: unknown): Loose[] => (Array.isArray(v) ? v.map(rec) : []);

function normConfidence(v: unknown): AccreditationEntry["confidence"] {
  const s = String(v ?? "");
  if (s.startsWith("VERIFIED")) return "VERIFIED";
  if (s.startsWith("REPORTED")) return "REPORTED";
  return "UNVERIFIED";
}

/** A legal registration or eligibility listing, not a quality accreditation. */
const REGISTRATION_BODY =
  /\b(ILEP|CRICOS)\b|private language institution registration|registered private training|\bregistration\b/i;

function typed(
  raw: Loose,
  origin: string,
  rowCheckedOn: unknown,
  fixed?: { body?: string; kind?: AccreditationEntry["kind"] },
): AccreditationEntry {
  const confidence = normConfidence(raw.confidence);
  const registerUrl = str(raw.registerUrl);
  const registerShows = str(raw.registerShows);
  const claimUrl =
    str(raw.claimSourceUrl) ?? str(raw.schoolClaimUrl) ?? str(raw.sourceUrl);
  const body = fixed?.body ?? str(raw.body) ?? str(raw.claim) ?? "(unnamed)";
  const kind: AccreditationEntry["kind"] =
    fixed?.kind ??
    (REGISTRATION_BODY.test(body)
      ? "registration"
      : confidence === "VERIFIED" && registerUrl && registerShows
        ? "verified"
        : "claim");
  // Evidence from a register points at the register; a claim points at the page where the school made it.
  // When neither exists the source stays null: a source is never invented.
  const sourceUrl =
    kind === "claim" ? (claimUrl ?? registerUrl) : (registerUrl ?? claimUrl);
  const claimText = str(raw.claimedBySchool) ?? str(raw.claim);
  return {
    kind,
    body,
    sourceUrl,
    checkedOn: str(raw.checkedOn) ?? str(rowCheckedOn),
    registerUrl,
    registerShows,
    claimText,
    registrationNumber: kind === "registration" ? str(raw.code) : null,
    confidence,
    origin,
  };
}

/**
 * The importer's accreditation vocabulary (quality | registration |
 * claim_unverified). A register-verified entry is `quality` (this includes a
 * verified regulator listing that carries no number, e.g. NZQA); a numbered
 * registration stays `registration`; everything else is a school's claim.
 */
export function toImporterAccreditation(e: AccreditationEntry): Loose {
  const kind =
    e.kind === "verified" ||
    (e.kind === "registration" && e.confidence === "VERIFIED" && e.registerUrl)
      ? "quality"
      : e.kind === "registration" && e.registrationNumber && e.registerUrl
        ? "registration"
        : "claim_unverified";
  const out: Loose = {
    body: e.body,
    kind,
    registrationNumber: e.registrationNumber,
    registerUrl: e.registerUrl,
    registerShows: e.registerShows,
    checkedOn: e.checkedOn,
    confidence: e.confidence,
  };
  // A school's own boast ("top marks", "no. 1") is not carried into the catalogue; the batch's
  // wording stays in accreditationEntries and originalAccreditations, not in the importer view.
  if (
    kind === "claim_unverified" &&
    e.registerShows &&
    RANKING_WORDS.test(e.registerShows)
  ) {
    out.registerShows =
      "The school states this on its own site; not checked against a register.";
  }
  return out;
}

/** "London (Holland Park)" -> "London"; "Clark, Philippines" -> "Clark". Display only; `city` is untouched. */
export function cleanCityName(city: string): string {
  return city
    .replace(/\(.*?\)/g, "")
    .replace(/,.*$/, "")
    .trim();
}

export function citySlugOf(city: string): string {
  return slugify(cleanCityName(city).replace(/['’]/g, ""));
}

export function normalizeAccreditations(row: Loose): AccreditationEntry[] {
  const out: AccreditationEntry[] = [];
  for (const a of list(row.accreditations))
    out.push(typed(a, "accreditations", row.checkedOn));
  for (const a of list(row.accreditationClaims))
    out.push(typed(a, "accreditationClaims", row.checkedOn, { kind: "claim" }));
  for (const a of list(row.accreditationClaimsNotVerified)) {
    out.push(
      typed(a, "accreditationClaimsNotVerified", row.checkedOn, {
        kind: "claim",
        body: str(a.claim) ?? "(unnamed claim)",
      }),
    );
  }
  for (const a of list(row.registrations)) {
    const body =
      [str(a.type), str(a.code)].filter(Boolean).join(" ") ||
      "(unnamed registration)";
    out.push(
      typed(a, "registrations", row.checkedOn, { kind: "registration", body }),
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

/** Problems with who the school is, as opposed to what it charges. */
const IDENTITY_CODES = new Set([
  "identity-unverified",
  "unplaceable",
  "website-is-registry",
  "own-site-unverified",
]);

function summarise(errors: Issue[]): string {
  // One kind of error: say what it is in words, not just where it is.
  if (new Set(errors.map((e) => e.code)).size === 1) {
    return `${errors.length} × ${errors[0]!.code}: ${errors[0]!.message}`;
  }
  const shown = errors.slice(0, 4).map((e) => `${e.code} (${e.path})`);
  const more =
    errors.length > shown.length
      ? `; +${errors.length - shown.length} more`
      : "";
  return `${errors.length} error${errors.length === 1 ? "" : "s"}: ${shown.join("; ")}${more}`;
}

function accreditationSummary(entries: AccreditationEntry[]): string {
  const verified = entries
    .filter((e) => e.kind === "verified")
    .map((e) => e.body.split(" (")[0]);
  if (verified.length > 0)
    return `accreditation verified on the register: ${[...new Set(verified)].join(", ")}`;
  if (entries.some((e) => e.kind === "registration"))
    return "registration recorded; no quality accreditation verified";
  return "no accreditation verified (school claims, if any, are labelled as claims)";
}

function decide(
  row: Loose,
  issues: Issue[],
  override: Override | undefined,
  entries: AccreditationEntry[],
): { status: LoadStatus; reason: string } {
  const originalStatus = row.loadStatus as LoadStatus | undefined;
  const originalReason = str(row.loadStatusReason);

  const blocked = blockedReason(row);
  if (blocked) {
    if (override?.loadStatus === "ready")
      throw new Error(
        `${String(row.slug)}: override cannot make a blocked school ready (${blocked})`,
      );
    if (
      originalStatus === "excluded" ||
      originalStatus === "waiting-for-price-list"
    ) {
      return { status: originalStatus, reason: originalReason ?? blocked };
    }
    return { status: "excluded", reason: blocked };
  }
  if (override)
    return {
      status: override.loadStatus,
      reason: `${override.reason} (${override.source})`,
    };

  const errors = issues.filter((i) => i.severity === "error");
  const wasReady = originalStatus === "ready";
  if (!hasPricedVerifiedCourse(row)) {
    const identity = errors.filter((e) => IDENTITY_CODES.has(e.code));
    if (identity.length > 0)
      return {
        status: "needs-review",
        reason: `Not placed or not verified at the school's own site; ${summarise(identity)}`,
      };
    const courses = list(row.courses);
    return {
      status: "waiting-for-price-list",
      reason:
        originalStatus === "waiting-for-price-list" && originalReason
          ? originalReason
          : `No verified published price in the research (${courses.length} course${courses.length === 1 ? "" : "s"} recorded, none with a VERIFIED integer price); needs a written price list from the school.`,
    };
  }
  if (errors.length > 0) {
    return {
      status: "needs-review",
      reason: `${wasReady ? "Research marked it ready, but it fails validation: " : "Fails validation: "}${summarise(errors)}`,
    };
  }
  const n = list(row.courses).filter(
    (c) =>
      Number.isInteger(c.priceAmountMinor) &&
      String(c.confidence ?? "").startsWith("VERIFIED"),
  ).length;
  return {
    status: "ready",
    reason:
      wasReady && originalReason
        ? originalReason
        : `${n} course price${n === 1 ? "" : "s"} read from the school's own pages and marked VERIFIED; identity VERIFIED; ${accreditationSummary(entries)}.`,
  };
}

// ---------------------------------------------------------------------------
// Importer shape
// ---------------------------------------------------------------------------

/** Add documented tiers, refusing any amount the course's own price text does not contain. */
function withTiers(
  course: Loose,
  slug: string,
  fixes: Fixes,
  used: Set<object>,
): Loose {
  const fix = fixes.courseTiers.find(
    (f) => f.slug === slug && f.title === course.title,
  );
  if (!fix) return course;
  used.add(fix);
  const text = String(course.priceCovers ?? "").replace(
    /(\d)[ ,](\d{3})(?!\d)/g,
    "$1$2",
  );
  for (const tier of fix.tiers) {
    // The course's own stored price is the first rung of its ladder.
    if (tier.priceMinor === course.priceAmountMinor) continue;
    const amount = String(tier.priceMinor / 100);
    if (!new RegExp(`(?<![\\d.])${amount}(?!\\d)`).test(text)) {
      throw new Error(
        `${slug} "${fix.title}": tier ${tier.weeks} amount ${amount} is not in the course's price text`,
      );
    }
  }
  // The batch's own tiers (a different shape, or a mix of years) are kept beside the importer's.
  const own = Array.isArray(course.priceTiers) ? course.priceTiers : [];
  return {
    ...course,
    priceTiers: fix.tiers,
    ...(own.length > 0 ? { priceTiersOriginal: own } : {}),
  };
}

/** Apply documented field fixes to one course or accommodation item; refuses to overwrite a value the fix does not name. */
type FieldFix = {
  slug: string;
  title?: string;
  name?: string;
  set?: Record<string, unknown>;
  expect?: Record<string, unknown>;
  append?: Record<string, string>;
  evidence: string;
  checkedOn: string;
};
function withFieldFixes(
  item: Loose,
  slug: string,
  list: readonly FieldFix[],
  kind: "course" | "accommodation" | "row",
  used: Set<object>,
  applied: string[],
): Loose {
  const label =
    kind === "course" ? "title" : kind === "accommodation" ? "name" : null;
  let out = item;
  for (const fx of list) {
    const target = label === null ? "*" : fx[label];
    if (
      fx.slug !== slug ||
      (label !== null && target !== "*" && target !== item[label])
    )
      continue;
    used.add(fx);
    out = { ...out };
    const who = label === null ? slug : `${slug} "${String(item[label])}"`;
    for (const [key, value] of Object.entries(fx.set ?? {})) {
      const current = out[key];
      const expected = fx.expect?.[key];
      if (current !== null && current !== undefined && current !== expected) {
        throw new Error(
          `${who}: ${key} is already ${JSON.stringify(current)}; a fix that replaces it must name that value in expect`,
        );
      }
      out[key] = value;
    }
    for (const [key, extra] of Object.entries(fx.append ?? {})) {
      const current = out[key];
      if (typeof current !== "string" || current.includes(extra.trim())) {
        throw new Error(
          `${who}: cannot append to ${key} (missing, not text, or already there)`,
        );
      }
      out[key] = `${current}${extra}`;
    }
    const fields = [
      ...Object.keys(fx.set ?? {}),
      ...Object.keys(fx.append ?? {}),
    ].join(", ");
    applied.push(
      label === null
        ? `row: ${fields}; ${fx.evidence} [${fx.checkedOn}]`
        : `${kind} "${String(item[label])}": ${fields}; ${fx.evidence} [${fx.checkedOn}]`,
    );
  }
  return out;
}

/** Additive only: adds the importer's names for facts the batch already holds. */
function importerCourse(c: unknown): Loose {
  const course = rec(c);
  const out: Loose = { ...course };
  // A stored price that is only the shortest-booking rate of a published ladder is exact for that
  // length, not a "from" price; the batch's own flag is kept beside it.
  const ladder = list(course.priceTiers);
  if (
    course.priceIsFrom === true &&
    ladder.length >= 2 &&
    ladder[0]!.priceMinor === course.priceAmountMinor
  ) {
    out.priceIsFrom = false;
    out.priceIsFromOriginal = true;
  }
  if (course.priceUnitInferred !== undefined && out.unitInferred === undefined)
    out.unitInferred = course.priceUnitInferred;
  // The importer stores whole hours. A decimal (20 lessons x 50 min = 16.7) is never rounded: it is kept
  // beside the course, and written into the notes text when no lessons figure carries the same fact.
  if (
    typeof course.hoursPerWeek === "number" &&
    !Number.isInteger(course.hoursPerWeek)
  ) {
    out.hoursPerWeekOriginal = course.hoursPerWeek;
    out.hoursPerWeek = null;
    if (course.lessonsPerWeek == null) {
      out.priceCoversOriginal = course.priceCovers ?? null;
      out.priceCovers =
        `${String(course.priceCovers ?? "").trim()} The research recorded ${course.hoursPerWeek} hours per week.`.trim();
    }
  }
  const promotion = rec(course.promotion);
  const firstSale = list(promotion.salePriceTiers)[0];
  if (
    firstSale &&
    typeof firstSale.priceMinor === "number" &&
    typeof promotion.validUntil === "string"
  ) {
    out.promo = {
      priceMinor: firstSale.priceMinor,
      endsOn: promotion.validUntil,
      note: str(promotion.description),
    };
  }
  return out;
}

const hasPrice = (c: Loose): boolean => Number.isInteger(c.priceAmountMinor);

/** The importer needs a price on every course, so unpriced ones are listed apart, not dropped. */
function splitCourses(row: Loose): Loose {
  const courses = list(row.courses);
  const priced = courses.filter(hasPrice);
  if (priced.length === courses.length) return row;
  return {
    ...row,
    courses: priced,
    unpricedCourses: courses.filter((c) => !hasPrice(c)),
  };
}

// ---------------------------------------------------------------------------
// Merge
// ---------------------------------------------------------------------------

export function mergeSources(
  sources: SourceInput[],
  overrides: Record<string, Override>,
  fixes: Fixes = NO_FIXES,
): MergeResult {
  const usedFixes = new Set<object>();
  const rows: Loose[] = [];
  const skipped: MergeResult["skipped"] = [];
  const usedSlugs = new Set<string>();
  const collisions = new Map<string, string>();
  const entriesBySlug = new Map<string, AccreditationEntry[]>();

  for (const src of sources) {
    src.json.schools.forEach((original, index) => {
      if (
        typeof original.ref === "string" &&
        !Array.isArray(original.courses)
      ) {
        // A pointer to a row that lives in another batch, not a school.
        const target = String(original.ref).split("#")[1] ?? "";
        const resolved = sources.some(
          (s) =>
            s.key === "v0" && s.json.schools.some((x) => x.slug === target),
        );
        if (!resolved)
          throw new Error(
            `${src.key}[${index}]: reference ${String(original.ref)} does not resolve to a v0 row`,
          );
        skipped.push({
          slug: String(original.slug),
          source: src.key,
          reason: `Reference to the v0 row "${target}"; included once, from v0.`,
        });
        return;
      }
      const originalSlug = String(original.slug);
      let slug = originalSlug;
      if (usedSlugs.has(slug)) {
        slug = `${originalSlug}-${src.key}`;
        for (let n = 2; usedSlugs.has(slug); n += 1)
          slug = `${originalSlug}-${src.key}${n}`;
        collisions.set(
          slug,
          `Slug "${originalSlug}" is already used by an earlier batch; this row was renamed "${slug}" and needs a human decision.`,
        );
      }
      usedSlugs.add(slug);
      const entries = normalizeAccreditations(original);
      const applied: string[] = [];
      for (const fx of fixes.accreditationSources.filter(
        (f) => f.slug === slug,
      )) {
        const entry = entries.find((e) => e.body === fx.body && !e.sourceUrl);
        if (!entry) continue;
        usedFixes.add(fx);
        entry.sourceUrl = fx.sourceUrl;
        if (fx.kind) entry.kind = fx.kind;
        applied.push(
          `accreditation "${fx.body}": source ${fx.sourceUrl}${fx.kind ? ` (downgraded to ${fx.kind})` : ""}; ${fx.evidence} [${fx.checkedOn}]`,
        );
      }
      let websiteUrl = original.websiteUrl;
      let sourceUrls = original.sourceUrls;
      for (const u of fixes.urlUpgrades.filter((f) => f.slug === slug)) {
        let hit = false;
        if (websiteUrl === u.was) {
          websiteUrl = u.now;
          hit = true;
        }
        if (Array.isArray(sourceUrls)) {
          sourceUrls = sourceUrls.map((x) => {
            if (x !== u.was) return x;
            hit = true;
            return u.now;
          });
        }
        if (hit) {
          usedFixes.add(u);
          applied.push(
            `url ${u.was} -> ${u.now}; ${u.evidence} [${u.checkedOn}]`,
          );
        }
      }
      entriesBySlug.set(slug, entries);
      const courses = Array.isArray(original.courses)
        ? original.courses.map((c) =>
            importerCourse(
              withTiers(
                withFieldFixes(
                  rec(c),
                  slug,
                  fixes.courseFields,
                  "course",
                  usedFixes,
                  applied,
                ),
                slug,
                fixes,
                usedFixes,
              ),
            ),
          )
        : original.courses;
      const accommodation = Array.isArray(original.accommodation)
        ? original.accommodation.map((a) =>
            withFieldFixes(
              rec(a),
              slug,
              fixes.accommodationFields,
              "accommodation",
              usedFixes,
              applied,
            ),
          )
        : original.accommodation;
      const patched = withFieldFixes(
        original,
        slug,
        fixes.rowFields,
        "row",
        usedFixes,
        applied,
      );
      const provenance: Loose = {
        batch: src.key,
        branch: src.branch,
        commit: src.commit,
        file: src.originalPath,
        originalSlug,
        originalIndex: index,
      };
      if (applied.length > 0) provenance.fixes = applied;
      if ("loadStatus" in original)
        provenance.originalLoadStatus = original.loadStatus;
      if ("loadStatusReason" in original)
        provenance.originalLoadStatusReason = original.loadStatusReason;
      rows.push({
        ...patched,
        ...(websiteUrl !== undefined ? { websiteUrl } : {}),
        ...(sourceUrls !== undefined ? { sourceUrls } : {}),
        slug,
        id: slug,
        ...(typeof original.city === "string" && original.city.trim() !== ""
          ? { citySlug: citySlugOf(original.city) }
          : {}),
        courses,
        accommodation,
        // The batch's own array stays verbatim; `accreditations` is the importer's view of it.
        originalAccreditations: original.accreditations,
        accreditations: entries.map(toImporterAccreditation),
        accreditationEntries: entries,
        provenance,
        loadStatus: "needs-review",
        loadStatusReason: "(pending validation)",
        issues: [],
        // Kept for decide(), removed below: the batch's own status.
        __original: {
          loadStatus: original.loadStatus,
          loadStatusReason: original.loadStatusReason,
        },
      });
    });
  }

  for (const fx of [
    ...fixes.courseTiers,
    ...fixes.courseFields,
    ...fixes.accommodationFields,
    ...fixes.rowFields,
    ...fixes.accreditationSources,
    ...fixes.urlUpgrades,
  ]) {
    if (!usedFixes.has(fx)) {
      const what =
        "title" in fx
          ? `course "${fx.title}"`
          : "name" in fx
            ? `accommodation "${fx.name}"`
            : "body" in fx
              ? `accreditation "${fx.body}"`
              : "was" in fx
                ? `address ${fx.was}`
                : "row";
      throw new Error(
        `fix for ${fx.slug} ${what} matches nothing in the merged dataset`,
      );
    }
  }
  for (const slug of Object.keys(overrides)) {
    if (!usedSlugs.has(slug))
      throw new Error(
        `override names "${slug}", which is not a school in the merged dataset`,
      );
  }

  // A city slug is unique across countries ("oxford" is Oxford, UK, a seeded city;
  // Oxford, Mississippi becomes "oxford-us"). The first country by code keeps the plain slug.
  const countriesBySlug = new Map<string, Set<string>>();
  for (const r of rows) {
    if (typeof r.citySlug !== "string") continue;
    const set = countriesBySlug.get(r.citySlug) ?? new Set<string>();
    set.add(String(r.country));
    countriesBySlug.set(r.citySlug, set);
  }
  for (const r of rows) {
    const countries = [
      ...(countriesBySlug.get(String(r.citySlug)) ?? []),
    ].sort();
    if (countries.length > 1 && countries[0] !== r.country) {
      r.citySlug = `${String(r.citySlug)}-${String(r.country)}`;
    }
  }

  const issuesBySlug = collectIssues(rows);
  for (const row of rows) {
    const slug = String(row.slug);
    const issues = [...(issuesBySlug.get(slug) ?? [])];
    const collision = collisions.get(slug);
    if (collision)
      issues.push({
        severity: "error",
        code: "slug-collision",
        path: "slug",
        message: collision,
      });

    const original = rec(row.__original);
    delete row.__original;
    const view: Loose = {
      ...row,
      loadStatus: original.loadStatus,
      loadStatusReason: original.loadStatusReason,
    };
    const { status, reason } = decide(
      view,
      issues,
      overrides[slug],
      entriesBySlug.get(slug) ?? [],
    );
    row.loadStatus = status;
    row.loadStatusReason = reason;
    row.issues = issues;
  }

  // The importer's own parser has the last word on every ready row.
  const bySlug = new Map(rows.map((r) => [String(r.slug), r]));
  const parsed = parseCatalogueFile({
    version: 1,
    schools: rows.filter((r) => r.loadStatus === "ready").map(splitCourses),
  });
  for (const bad of parsed.invalid) {
    const row = bySlug.get(bad.slug);
    if (!row) continue;
    (row.issues as Issue[]).push(
      ...bad.problems.map((message) => ({
        severity: "error" as const,
        code: "importer-contract",
        path: "(importer)",
        message,
      })),
    );
    const more =
      bad.problems.length > 3 ? `; +${bad.problems.length - 3} more` : "";
    row.loadStatus = "needs-review";
    row.loadStatusReason = `Fails the importer's own validation: ${bad.problems.slice(0, 3).join("; ")}${more}`;
  }
  for (const row of rows) {
    if (row.loadStatus === "ready") Object.assign(row, splitCourses(row));
  }
  return { rows, skipped };
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

interface Manifest {
  files: {
    key: string;
    file: string;
    branch: string;
    commit: string;
    originalPath: string;
  }[];
}

/** One research draft of data/catalogue/about-stories/batch-N.json (only the fields the site loads). */
export interface AboutStory {
  slug: string;
  about_en: string;
  about_ar: string;
  about_ar_status: string;
  checked_on: string;
  source_urls: string[];
}

/**
 * Each story as a guarded `rowFields` fix: the five description fields are set
 * together, an unknown slug fails (the generic "matches nothing" check), and a
 * row that already has a description fails (no `expect` is given). `photos` and
 * `notes` are research material and are never copied.
 */
export function aboutStoryFixes(
  batches: { batch: string; stories: Loose[] }[],
): Fixes["rowFields"] {
  return batches.flatMap(({ batch, stories }) =>
    stories.map((raw, i) => {
      const where = `about-stories ${batch}[${i}]`;
      const s = rec(raw);
      for (const key of [
        "slug",
        "about_en",
        "about_ar",
        "about_ar_status",
        "checked_on",
      ] as const)
        if (str(s[key]) === null)
          throw new Error(`${where}: ${key} is missing or empty`);
      if (
        !Array.isArray(s.source_urls) ||
        s.source_urls.length === 0 ||
        !s.source_urls.every((u) => str(u) !== null)
      )
        throw new Error(`${where}: source_urls must be a non-empty list`);
      return {
        slug: String(s.slug),
        set: {
          descriptionEn: s.about_en,
          descriptionAr: s.about_ar,
          descriptionArStatus: s.about_ar_status,
          descriptionCheckedOn: s.checked_on,
          descriptionSourceUrls: s.source_urls,
        },
        evidence: `About story, ${batch}: written from the school's own pages`,
        checkedOn: String(s.checked_on),
      };
    }),
  );
}

/** about-stories/batch-*.json in sorted order (batch-10 after batch-9 would need padding; there are six). */
export function readAboutStories(
  root = ".",
): { batch: string; stories: Loose[] }[] {
  const dir = `${root}/data/catalogue/about-stories`;
  return readdirSync(dir)
    .filter((f) => /^batch-\d+\.json$/.test(f))
    .sort()
    .map((f) => {
      const stories = JSON.parse(
        readFileSync(`${dir}/${f}`, "utf8"),
      ) as unknown;
      if (!Array.isArray(stories))
        throw new Error(`${dir}/${f}: expected a JSON array of stories`);
      return { batch: f.replace(/\.json$/, ""), stories: stories as Loose[] };
    });
}

/**
 * A story is joined to a school by slug alone, so check it really describes that school: same name,
 * same website, same country, and the row is `ready` (the story checks only run on ready rows, so a
 * story on any other row would go unchecked). Run on the merged rows, after the fixes were applied.
 */
export function assertAboutStoriesMatch(
  batches: { batch: string; stories: Loose[] }[],
  rows: Loose[],
): void {
  const bySlug = new Map(rows.map((r) => [String(r.slug), r]));
  for (const { batch, stories } of batches)
    stories.forEach((story, i) => {
      const where = `about-stories ${batch}[${i}] (${String(story.slug)})`;
      const row = bySlug.get(String(story.slug));
      if (!row) return; // an unknown slug already failed in the merge
      const differs = (what: string, mine: unknown, theirs: unknown) => {
        throw new Error(
          `${where}: ${what} is ${JSON.stringify(mine)} in the story but ${JSON.stringify(theirs)} on the school row; the story may belong to another school`,
        );
      };
      if (story.school_name !== row.name)
        differs("school_name", story.school_name, row.name);
      if (story.website_url !== row.websiteUrl)
        differs("website_url", story.website_url, row.websiteUrl);
      const country = COUNTRIES[String(row.country)]?.nameEn;
      // A country code we have no name for cannot be checked: fail closed.
      if (country === undefined) differs("country", story.country, row.country);
      else if (story.country !== country)
        differs("country", story.country, country);
      if (row.loadStatus !== "ready")
        throw new Error(
          `${where}: the school row is "${String(row.loadStatus)}", not ready, so its story would never be checked or loaded`,
        );
    });
}

export interface BuildOptions {
  /**
   * Fold data/catalogue/about-stories into the rows. Off by default so the
   * committed schools.merged.json is reproducible from what it was built from.
   */
  aboutStories?: boolean;
}

export function buildMerged(
  root = ".",
  options: BuildOptions = {},
): MergeResult {
  const manifest = JSON.parse(
    readFileSync(`${root}/data/catalogue/sources/MANIFEST.json`, "utf8"),
  ) as Manifest;
  const sources: SourceInput[] = manifest.files.map((f) => ({
    key: f.key,
    branch: f.branch,
    commit: f.commit,
    originalPath: f.originalPath,
    json: JSON.parse(readFileSync(`${root}/${f.file}`, "utf8")) as {
      schools: Loose[];
    },
  }));
  let overrides: Record<string, Override> = {};
  try {
    overrides = JSON.parse(
      readFileSync(`${root}/data/catalogue/merge-overrides.json`, "utf8"),
    ) as Record<string, Override>;
  } catch {
    overrides = {};
  }
  let fixes: Fixes = NO_FIXES;
  try {
    fixes = {
      ...NO_FIXES,
      ...(JSON.parse(
        readFileSync(`${root}/data/catalogue/merge-fixes.json`, "utf8"),
      ) as Partial<Fixes>),
    };
  } catch {
    fixes = NO_FIXES;
  }
  if (!options.aboutStories) return mergeSources(sources, overrides, fixes);
  const stories = readAboutStories(root);
  const merged = mergeSources(sources, overrides, {
    ...fixes,
    rowFields: [...fixes.rowFields, ...aboutStoryFixes(stories)],
  });
  assertAboutStoriesMatch(stories, merged.rows);
  return merged;
}

/** Names and slugs as the database seed spells them; an existing country is never altered by the importer. */
const COUNTRIES: Record<string, { slug: string; nameEn: string }> = {
  au: { slug: "australia", nameEn: "Australia" },
  ca: { slug: "canada", nameEn: "Canada" },
  cy: { slug: "cyprus", nameEn: "Cyprus" },
  gb: { slug: "united-kingdom", nameEn: "United Kingdom" },
  ie: { slug: "ireland", nameEn: "Ireland" },
  mt: { slug: "malta", nameEn: "Malta" },
  my: { slug: "malaysia", nameEn: "Malaysia" },
  nz: { slug: "new-zealand", nameEn: "New Zealand" },
  ph: { slug: "philippines", nameEn: "Philippines" },
  sg: { slug: "singapore", nameEn: "Singapore" },
  us: { slug: "united-states", nameEn: "United States" },
  za: { slug: "south-africa", nameEn: "South Africa" },
};

export interface CatalogueFile {
  version: 1;
  generatedOn: string;
  status: string;
  countries: { code: string; slug: string; nameEn: string }[];
  cities: { countryCode: string; slug: string; nameEn: string; nameAr: null }[];
  schools: Loose[];
}

/** The file the importer reads: `{ version: 1, cities, schools }`. */
export function buildFile(
  root = ".",
  options: BuildOptions = {},
): {
  file: CatalogueFile;
  skipped: MergeResult["skipped"];
} {
  const { rows, skipped } = buildMerged(root, options);
  const cities = new Map<string, CatalogueFile["cities"][number]>();
  for (const r of rows) {
    if (r.loadStatus !== "ready") continue;
    const slug = String(r.citySlug);
    const city = {
      countryCode: String(r.country),
      slug,
      nameEn: cleanCityName(String(r.city)),
      nameAr: null,
    };
    const prev = cities.get(slug);
    if (prev && prev.countryCode !== city.countryCode)
      throw new Error(
        `city slug "${slug}" is used in ${prev.countryCode} and ${city.countryCode}`,
      );
    cities.set(slug, city);
  }
  // The newest research date in the data: deterministic, so the file only changes when the data does.
  const generatedOn = rows
    .map((r) => String(r.checkedOn))
    .sort()
    .at(-1)!;
  const countries = [
    ...new Set(
      rows
        .filter((r) => r.loadStatus === "ready")
        .map((r) => String(r.country)),
    ),
  ]
    .sort()
    .map((code) => {
      const known = COUNTRIES[code];
      if (!known)
        throw new Error(`no name and slug known for country "${code}"`);
      return { code, ...known };
    });
  const file: CatalogueFile = {
    version: 1,
    generatedOn,
    status:
      "LOADED_2026-11-10_42. Only loadStatus ready rows are loadable; see docs/catalogue/VALIDATION_REPORT.md.",
    countries,
    cities: [...cities.values()].sort((a, b) => a.slug.localeCompare(b.slug)),
    schools: rows,
  };
  return { file, skipped };
}

const say = (message: string): void => {
  process.stdout.write(`${message}\n`);
};

/** The command line. Returns the exit code; writes the output file only when the dataset has no violations. */
export function cli(
  args: string[],
  deps: {
    build?: typeof buildFile;
    write?: (path: string, text: string) => void;
  } = {},
): number {
  const build = deps.build ?? buildFile;
  const write = deps.write ?? writeFileSync;
  const outAt = args.indexOf("--out");
  const out = outAt >= 0 ? args[outAt + 1] : undefined;
  if (!out || out.startsWith("--")) {
    // No default path: a changed schools.merged.json is a new fingerprint (D-0067) and must be a deliberate act.
    console.error(
      "usage: pnpm catalogue:merge --out <path> [--about-stories]\n" +
        "  --out            where to write the merged file (required; there is no default)\n" +
        "  --about-stories  also fold data/catalogue/about-stories/batch-*.json into the rows",
    );
    return 2;
  }
  const aboutStories = args.includes("--about-stories");
  const { file, skipped } = build(".", { aboutStories });
  const rows = file.schools;
  const report = validateDataset(rows);
  if (report.violations.length > 0) {
    console.error(
      `\nVIOLATIONS (${report.violations.length}); nothing was written to ${out}:`,
    );
    for (const v of report.violations) console.error(`  - ${v}`);
    return 1;
  }
  write(out, `${JSON.stringify(file, null, 2)}\n`);
  say(
    `wrote ${out}: ${rows.length} rows (${skipped.length} reference row(s) resolved, not duplicated)`,
  );
  if (aboutStories) {
    const folded = readAboutStories().reduce((n, b) => n + b.stories.length, 0);
    const matched = rows.filter((r) => r.descriptionEn !== undefined).length;
    say(`about stories: ${folded} folded, ${matched} schools carry one`);
  }
  for (const s of skipped)
    say(`  skipped ${s.slug} (${s.source}): ${s.reason}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exit(cli(process.argv.slice(2)));
