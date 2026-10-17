/**
 * Canonical domain vocabularies.
 *
 * These arrays are the single source of truth: the Drizzle schema builds its
 * Postgres enums from them, and the API contracts validate against them. Adding
 * a value here is a schema change and needs a migration.
 */

import { AGENCY_SIGN_IN_ENABLED } from "./agency-access";

/** Public account types plus the private internal `admin` role. */
export const USER_ROLES = [
  "student",
  "parent",
  "school",
  "agent",
  "admin",
] as const;
export type UserRole = (typeof USER_ROLES)[number];

/**
 * Roles a member of the public may self-register as. `admin` is never one, and
 * `agent` is only while `AGENCY_SIGN_IN_ENABLED` (it is not: D-0052).
 */
export const PUBLIC_REGISTRATION_ROLES = AGENCY_SIGN_IN_ENABLED
  ? (["student", "parent", "school", "agent"] as const)
  : (["student", "parent", "school"] as const);
export type PublicRegistrationRole = (typeof PUBLIC_REGISTRATION_ROLES)[number];

export const USER_STATUSES = [
  "pending_verification",
  "active",
  "suspended",
  "deactivated",
] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** How a guardian is related to a student. */
export const GUARDIAN_RELATIONSHIPS = [
  "parent",
  "legal_guardian",
  "other_relative",
] as const;
export type GuardianRelationship = (typeof GUARDIAN_RELATIONSHIPS)[number];

/**
 * A guardian link only grants access while `active`. A parent claiming a child
 * does not by itself confer access; the link is verified first.
 */
export const GUARDIANSHIP_STATUSES = ["pending", "active", "revoked"] as const;
export type GuardianshipStatus = (typeof GUARDIANSHIP_STATUSES)[number];

/**
 * An agent's link to a student it represents (D-0026). The same life cycle
 * as a guardianship, kept as its own vocabulary because it grants something
 * different: a parent sees all of a child's applications; an agent only the
 * ones it is assigned to.
 */
export const AGENT_LINK_STATUSES = ["pending", "active", "revoked"] as const;
export type AgentLinkStatus = (typeof AGENT_LINK_STATUSES)[number];

/**
 * What a person can ask of us about their own data (PDPL rights). Fulfilled by
 * an administrator, not automatically: erasing an account has to weigh what a
 * school has already received, which is a person's judgement.
 */
export const DATA_REQUEST_TYPES = ["export", "deletion"] as const;
export type DataRequestType = (typeof DATA_REQUEST_TYPES)[number];

export const DATA_REQUEST_STATUSES = ["open", "completed", "declined"] as const;
export type DataRequestStatus = (typeof DATA_REQUEST_STATUSES)[number];

/** CEFR levels, used for both learner ability and course entry requirements. */
export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const COURSE_TYPES = [
  "general_english",
  "intensive_english",
  "business_english",
  "english_for_academic_purposes",
  "ielts_preparation",
  "toefl_preparation",
  "junior_programme",
  "private_tuition",
] as const;
export type CourseType = (typeof COURSE_TYPES)[number];

export const ACCOMMODATION_TYPES = [
  "homestay",
  "student_residence",
  "shared_apartment",
  "private_apartment",
  "hotel",
] as const;
export type AccommodationType = (typeof ACCOMMODATION_TYPES)[number];

/** Whether a listed price is charged per week or once for the whole course. */
export const PRICE_UNITS = ["per_week", "per_course", "per_night"] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];

export const PUBLICATION_STATUSES = ["draft", "published", "archived"] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

/**
 * Application lifecycle. Transitions are constrained in
 * `src/server/domain/application-status.ts` — do not move an application
 * between arbitrary states.
 */
export const APPLICATION_STATUSES = [
  "draft",
  "submitted",
  "under_review",
  "awaiting_documents",
  "conditional_offer",
  "offer_issued",
  "offer_accepted",
  "payment_pending",
  "confirmed",
  "enrolled",
  "rejected",
  "withdrawn",
  "cancelled",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** The end-to-end journey the platform intends to manage. */
export const JOURNEY_STAGES = [
  "discovery",
  "application",
  "acceptance",
  "visa",
  "accommodation",
  "flight",
  "pre_departure",
  "arrival",
  "study",
] as const;
export type JourneyStage = (typeof JOURNEY_STAGES)[number];

export const JOURNEY_STEP_STATUSES = [
  "not_started",
  "in_progress",
  "blocked",
  "complete",
  "not_applicable",
] as const;
export type JourneyStepStatus = (typeof JOURNEY_STEP_STATUSES)[number];

/**
 * Document categories. Everything here is treated as sensitive personal data
 * and stored in private object storage — see docs/SECURITY.md.
 */
export const DOCUMENT_TYPES = [
  "passport",
  "national_id",
  "photograph",
  "visa",
  "academic_transcript",
  "english_test_result",
  "proof_of_funds",
  "offer_letter",
  "other",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_STATUSES = [
  "uploaded",
  "under_review",
  "verified",
  "rejected",
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const DISCOUNT_TYPES = ["percentage", "fixed_amount"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

/** What a promotion may be restricted to. */
export const PROMOTION_SCOPES = ["platform", "school", "course"] as const;
export type PromotionScope = (typeof PROMOTION_SCOPES)[number];
