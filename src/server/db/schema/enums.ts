import { pgEnum } from "drizzle-orm/pg-core";

import {
  AI_AGENT_CONTROL_STATES,
  AI_AGENT_EVENT_TYPES,
  AI_AGENT_IMPLEMENTATION_STATUSES,
  AI_INTEGRATION_CHECK_OUTCOMES,
  AI_APPROVAL_STATUSES,
  AI_EVENT_OUTCOMES,
  AI_EXECUTION_STATUSES,
  AI_TRIGGER_KINDS,
  AI_WAITING_ON,
} from "@/server/domain/ai-agents";
import { ENQUIRY_STATUSES } from "@/server/domain/admissions";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_SEVERITIES,
  COMPLAINT_STATUSES,
} from "@/server/domain/complaints";
import {
  KNOWLEDGE_AUDIENCES,
  KNOWLEDGE_KINDS,
  KNOWLEDGE_ORIGINS,
  KNOWLEDGE_STATUSES,
  SUPPORT_CASE_STATUSES,
} from "@/server/domain/knowledge";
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

/** AI agent monitoring (D-0036). Named `ai_*` so they never collide with the human `agent` role. */
export const aiAgentImplementationStatusEnum = pgEnum(
  "ai_agent_implementation_status",
  AI_AGENT_IMPLEMENTATION_STATUSES,
);
export const aiAgentControlStateEnum = pgEnum(
  "ai_agent_control_state",
  AI_AGENT_CONTROL_STATES,
);
export const aiExecutionStatusEnum = pgEnum(
  "ai_execution_status",
  AI_EXECUTION_STATUSES,
);
export const aiWaitingOnEnum = pgEnum("ai_waiting_on", AI_WAITING_ON);
export const aiTriggerKindEnum = pgEnum("ai_trigger_kind", AI_TRIGGER_KINDS);
export const aiAgentEventTypeEnum = pgEnum(
  "ai_agent_event_type",
  AI_AGENT_EVENT_TYPES,
);
export const aiEventOutcomeEnum = pgEnum("ai_event_outcome", AI_EVENT_OUTCOMES);
export const aiApprovalStatusEnum = pgEnum(
  "ai_approval_status",
  AI_APPROVAL_STATUSES,
);
export const aiIntegrationCheckOutcomeEnum = pgEnum(
  "ai_integration_check_outcome",
  AI_INTEGRATION_CHECK_OUTCOMES,
);

/** Knowledge base and support cases (D-0038). */
export const knowledgeKindEnum = pgEnum("knowledge_kind", KNOWLEDGE_KINDS);
export const knowledgeStatusEnum = pgEnum(
  "knowledge_status",
  KNOWLEDGE_STATUSES,
);
export const knowledgeOriginEnum = pgEnum(
  "knowledge_origin",
  KNOWLEDGE_ORIGINS,
);
export const knowledgeAudienceEnum = pgEnum(
  "knowledge_audience",
  KNOWLEDGE_AUDIENCES,
);
export const supportCaseStatusEnum = pgEnum(
  "support_case_status",
  SUPPORT_CASE_STATUSES,
);

export const complaintCategoryEnum = pgEnum(
  "complaint_category",
  COMPLAINT_CATEGORIES,
);
export const complaintSeverityEnum = pgEnum(
  "complaint_severity",
  COMPLAINT_SEVERITIES,
);
export const complaintStatusEnum = pgEnum(
  "complaint_status",
  COMPLAINT_STATUSES,
);

export const admissionsEnquiryStatusEnum = pgEnum(
  "admissions_enquiry_status",
  ENQUIRY_STATUSES,
);
