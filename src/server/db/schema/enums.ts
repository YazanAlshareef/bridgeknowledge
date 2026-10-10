import { pgEnum } from "drizzle-orm/pg-core";

import {
  ACCOMMODATION_TYPES,
  APPLICATION_STATUSES,
  CEFR_LEVELS,
  COURSE_TYPES,
  DISCOUNT_TYPES,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  GUARDIAN_RELATIONSHIPS,
  GUARDIANSHIP_STATUSES,
  AGENT_LINK_STATUSES,
  DATA_REQUEST_STATUSES,
  DATA_REQUEST_TYPES,
  JOURNEY_STAGES,
  JOURNEY_STEP_STATUSES,
  PRICE_UNITS,
  PROMOTION_SCOPES,
  PUBLICATION_STATUSES,
  USER_ROLES,
  USER_STATUSES,
} from "@/server/domain/enums";

/** Postgres enums generated from the canonical domain vocabularies. */
export const userRoleEnum = pgEnum("user_role", USER_ROLES);
export const userStatusEnum = pgEnum("user_status", USER_STATUSES);
export const guardianRelationshipEnum = pgEnum(
  "guardian_relationship",
  GUARDIAN_RELATIONSHIPS,
);
export const guardianshipStatusEnum = pgEnum(
  "guardianship_status",
  GUARDIANSHIP_STATUSES,
);
export const agentLinkStatusEnum = pgEnum(
  "agent_link_status",
  AGENT_LINK_STATUSES,
);
export const dataRequestTypeEnum = pgEnum(
  "data_request_type",
  DATA_REQUEST_TYPES,
);
export const dataRequestStatusEnum = pgEnum(
  "data_request_status",
  DATA_REQUEST_STATUSES,
);
export const cefrLevelEnum = pgEnum("cefr_level", CEFR_LEVELS);
export const courseTypeEnum = pgEnum("course_type", COURSE_TYPES);
export const accommodationTypeEnum = pgEnum(
  "accommodation_type",
  ACCOMMODATION_TYPES,
);
export const priceUnitEnum = pgEnum("price_unit", PRICE_UNITS);
export const publicationStatusEnum = pgEnum(
  "publication_status",
  PUBLICATION_STATUSES,
);
export const applicationStatusEnum = pgEnum(
  "application_status",
  APPLICATION_STATUSES,
);
export const journeyStageEnum = pgEnum("journey_stage", JOURNEY_STAGES);
export const journeyStepStatusEnum = pgEnum(
  "journey_step_status",
  JOURNEY_STEP_STATUSES,
);
export const documentTypeEnum = pgEnum("document_type", DOCUMENT_TYPES);
export const documentStatusEnum = pgEnum("document_status", DOCUMENT_STATUSES);
export const discountTypeEnum = pgEnum("discount_type", DISCOUNT_TYPES);
export const promotionScopeEnum = pgEnum("promotion_scope", PROMOTION_SCOPES);
