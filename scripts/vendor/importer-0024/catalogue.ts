/* VENDORED, UNMODIFIED. Source: claude/catalogue-0024 @ a633108 (unchanged since 7c1a533), src/server/domain/catalogue.ts. See catalogue-import.ts. */
/**
 * Vocabularies for the catalogue's provenance fields (migration 0024).
 *
 * Plain `text` columns with CHECK constraints rather than Postgres enums, so a
 * new value is one small migration instead of an `ALTER TYPE`. The constraints
 * are generated from these arrays, so each list exists once.
 */

/**
 * Bridge Knowledge's relationship to a school. The default is the honest one:
 * the page was built from the school's public information and the school has
 * agreed to nothing. Only an administrator moves a school off it; the importer
 * never does.
 */
export const PARTNER_STATUSES = [
  "public_information",
  "invited",
  "partner",
] as const;
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];

/**
 * Three different things the old `accreditations text[]` called one:
 *
 * - `quality`: a quality scheme or membership body (Eaquals, Languages Canada).
 * - `registration`: a government register with a number (CRICOS). Permission to
 *   enrol international students, not a measure of quality.
 * - `claim_unverified`: the school says so; no register was opened.
 */
export const ACCREDITATION_KINDS = [
  "quality",
  "registration",
  "claim_unverified",
] as const;
export type AccreditationKind = (typeof ACCREDITATION_KINDS)[number];

/** How sure the research is of a fact. */
export const CONFIDENCE_LEVELS = [
  "verified",
  "reported",
  "unverified",
] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

/**
 * What a stored price means.
 *
 * - `exact`: the school published this amount for this unit.
 * - `from`: the lowest of several; the real price depends on length or season.
 * - `estimate`: the school's own estimate, or an inferred figure.
 */
export const PRICE_BASES = ["exact", "from", "estimate"] as const;
export type PriceBasis = (typeof PRICE_BASES)[number];

/** What a `school_sources` row points at. */
export const SOURCE_KINDS = [
  "school_website",
  "price_list",
  "register",
  "other",
] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/** Postgres regular expression for an https URL with no whitespace. */
export const HTTPS_URL_PATTERN = "^https://[^[:space:]]+$";
