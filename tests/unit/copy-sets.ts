/**
 * Every exported per-locale copy set, in one list, so one test can hold them
 * all to the same rules. `copy-parity.test.ts` fails if a set is exported
 * anywhere in `src/` and is missing from here, so adding a set without adding
 * it here is not possible to do quietly.
 */
import { LOGIN_CONTEXT } from "@/app/login/login-copy";
import { ADMIN_AUTH_COPY } from "@/components/admin/auth/admin-auth-copy";
import { ADMIN_SUPPORT_COPY } from "@/components/admin/support/admin-support-copy";
import { ADMISSIONS_COPY } from "@/components/admissions/admissions-copy";
import { ADVISOR_COPY } from "@/components/advisor/advisor-copy";
import { AGENTS_COPY } from "@/components/admin/agents/agents-copy";
import { AGENT_WATCH_COPY } from "@/components/admin/agents/agent-watch-copy";
import { TRACK_COPY } from "@/components/admin/agents/track/track-copy";
import { CREDITS_COPY } from "@/components/photo-credits/credits-copy";
import { SCHOOL_EXTRA_COPY } from "@/components/discovery/school-extra-copy";
import { PROGRESS_COPY } from "@/components/application/progress-copy";
import { JOURNEY_STEPS_COPY } from "@/components/how-it-works/journey-steps-copy";
import { APPLICATION_COPY } from "@/components/application/application-copy";
import { ACCOUNT_EMAIL_COPY } from "@/components/auth/account-email-copy";
import { AUTH_COPY } from "@/components/auth/auth-copy";
import { CARE_COPY } from "@/components/admin/student-care/care-copy";
import { COMPARE_COPY } from "@/components/discovery/compare-copy";
import { COMPLAINTS_COPY } from "@/components/complaints/complaints-copy";
import { COURSE_COPY } from "@/components/discovery/course-copy";
import { DASHBOARD_COPY } from "@/components/dashboard/dashboard-copy";
import { DISCOVERY_COPY } from "@/components/discovery/search-copy";
import { FINDER_COPY } from "@/components/home/finder-copy";
import { HOME_COPY } from "@/components/home/home-copy";
import { HOW_IT_WORKS_COPY } from "@/components/how-it-works/how-it-works-copy";
import { JOURNEY_COPY } from "@/components/journey/journey-copy";
import { JOURNEY_STAGE_COPY } from "@/components/journey/journey-stage-copy";
import { LEGAL_COPY } from "@/components/legal/legal-copy";
import { MARKETING_COPY } from "@/components/admin/marketing/marketing-copy";
import { PRICING_COPY } from "@/components/admin/pricing/pricing-copy";
import { PRIVACY_COPY } from "@/components/privacy/privacy-copy";
import { RUNTIME_COPY } from "@/components/admin/runtime/runtime-copy";
import { SCHOOL_COPY } from "@/components/discovery/school-copy";
import { FORM_COPY } from "@/components/ui/form-copy";
import { SITE_COPY } from "@/components/ui/site-copy";
import { SUPPORT_COPY } from "@/components/support/support-copy";
import { VISA_COPY } from "@/components/visa/visa-copy";
import { PUBLIC_SIGN_IN_REFUSALS } from "@/components/admin/auth/admin-auth-copy";
import {
  APPLICATION_STATUS_LABEL,
  EARLIER_STEP_LABEL,
  STAGE_DESCRIPTION,
  STAGE_LABEL,
  STEP_STATUS_LABEL,
} from "@/components/journey/journey-labels";
import {
  VISA_NOTICE,
  VISA_NOTICE_NO_SOURCE,
} from "@/server/domain/visa-guidance";

export type RegisteredCopySet = {
  name: string;
  file: string;
  set: { en: unknown; ar: unknown };
};

export const COPY_SETS: RegisteredCopySet[] = [
  {
    name: "ADMIN_AUTH_COPY",
    file: "src/components/admin/auth/admin-auth-copy.ts",
    set: ADMIN_AUTH_COPY,
  },
  {
    name: "ADMIN_SUPPORT_COPY",
    file: "src/components/admin/support/admin-support-copy.ts",
    set: ADMIN_SUPPORT_COPY,
  },
  {
    name: "ADMISSIONS_COPY",
    file: "src/components/admissions/admissions-copy.ts",
    set: ADMISSIONS_COPY,
  },
  {
    name: "ADVISOR_COPY",
    file: "src/components/advisor/advisor-copy.ts",
    set: ADVISOR_COPY,
  },
  {
    name: "AGENTS_COPY",
    file: "src/components/admin/agents/agents-copy.ts",
    set: AGENTS_COPY,
  },
  {
    name: "AGENT_WATCH_COPY",
    file: "src/components/admin/agents/agent-watch-copy.ts",
    set: AGENT_WATCH_COPY,
  },
  {
    name: "TRACK_COPY",
    file: "src/components/admin/agents/track/track-copy.ts",
    set: TRACK_COPY,
  },
  {
    name: "CREDITS_COPY",
    file: "src/components/photo-credits/credits-copy.ts",
    set: CREDITS_COPY,
  },
  {
    name: "SCHOOL_EXTRA_COPY",
    file: "src/components/discovery/school-extra-copy.ts",
    set: SCHOOL_EXTRA_COPY,
  },
  {
    name: "PROGRESS_COPY",
    file: "src/components/application/progress-copy.ts",
    set: PROGRESS_COPY,
  },
  {
    name: "JOURNEY_STEPS_COPY",
    file: "src/components/how-it-works/journey-steps-copy.ts",
    set: JOURNEY_STEPS_COPY,
  },
  {
    name: "APPLICATION_COPY",
    file: "src/components/application/application-copy.ts",
    set: APPLICATION_COPY,
  },
  {
    name: "ACCOUNT_EMAIL_COPY",
    file: "src/components/auth/account-email-copy.ts",
    set: ACCOUNT_EMAIL_COPY,
  },
  {
    name: "AUTH_COPY",
    file: "src/components/auth/auth-copy.ts",
    set: AUTH_COPY,
  },
  {
    name: "LOGIN_CONTEXT",
    file: "src/app/login/login-copy.ts",
    set: LOGIN_CONTEXT,
  },
  {
    name: "CARE_COPY",
    file: "src/components/admin/student-care/care-copy.ts",
    set: CARE_COPY,
  },
  {
    name: "COMPARE_COPY",
    file: "src/components/discovery/compare-copy.ts",
    set: COMPARE_COPY,
  },
  {
    name: "COMPLAINTS_COPY",
    file: "src/components/complaints/complaints-copy.ts",
    set: COMPLAINTS_COPY,
  },
  {
    name: "COURSE_COPY",
    file: "src/components/discovery/course-copy.ts",
    set: COURSE_COPY,
  },
  {
    name: "DASHBOARD_COPY",
    file: "src/components/dashboard/dashboard-copy.ts",
    set: DASHBOARD_COPY,
  },
  {
    name: "DISCOVERY_COPY",
    file: "src/components/discovery/search-copy.ts",
    set: DISCOVERY_COPY,
  },
  {
    name: "FINDER_COPY",
    file: "src/components/home/finder-copy.ts",
    set: FINDER_COPY,
  },
  {
    name: "HOME_COPY",
    file: "src/components/home/home-copy.ts",
    set: HOME_COPY,
  },
  {
    name: "HOW_IT_WORKS_COPY",
    file: "src/components/how-it-works/how-it-works-copy.ts",
    set: HOW_IT_WORKS_COPY,
  },
  {
    name: "JOURNEY_COPY",
    file: "src/components/journey/journey-copy.ts",
    set: JOURNEY_COPY,
  },
  {
    name: "JOURNEY_STAGE_COPY",
    file: "src/components/journey/journey-stage-copy.ts",
    set: JOURNEY_STAGE_COPY,
  },
  {
    name: "LEGAL_COPY",
    file: "src/components/legal/legal-copy.ts",
    set: LEGAL_COPY,
  },
  {
    name: "MARKETING_COPY",
    file: "src/components/admin/marketing/marketing-copy.ts",
    set: MARKETING_COPY,
  },
  {
    name: "PRICING_COPY",
    file: "src/components/admin/pricing/pricing-copy.ts",
    set: PRICING_COPY,
  },
  {
    name: "PRIVACY_COPY",
    file: "src/components/privacy/privacy-copy.ts",
    set: PRIVACY_COPY,
  },
  {
    name: "RUNTIME_COPY",
    file: "src/components/admin/runtime/runtime-copy.ts",
    set: RUNTIME_COPY,
  },
  {
    name: "SCHOOL_COPY",
    file: "src/components/discovery/school-copy.ts",
    set: SCHOOL_COPY,
  },
  { name: "FORM_COPY", file: "src/components/ui/form-copy.ts", set: FORM_COPY },
  { name: "SITE_COPY", file: "src/components/ui/site-copy.ts", set: SITE_COPY },
  {
    name: "SUPPORT_COPY",
    file: "src/components/support/support-copy.ts",
    set: SUPPORT_COPY,
  },
  {
    name: "VISA_COPY",
    file: "src/components/visa/visa-copy.ts",
    set: VISA_COPY,
  },
  {
    name: "PUBLIC_SIGN_IN_REFUSALS",
    file: "src/components/admin/auth/admin-auth-copy.ts",
    set: PUBLIC_SIGN_IN_REFUSALS,
  },
  {
    name: "STAGE_LABEL",
    file: "src/components/journey/journey-labels.ts",
    set: STAGE_LABEL,
  },
  {
    name: "STAGE_DESCRIPTION",
    file: "src/components/journey/journey-labels.ts",
    set: STAGE_DESCRIPTION,
  },
  {
    name: "STEP_STATUS_LABEL",
    file: "src/components/journey/journey-labels.ts",
    set: STEP_STATUS_LABEL,
  },
  {
    name: "EARLIER_STEP_LABEL",
    file: "src/components/journey/journey-labels.ts",
    set: EARLIER_STEP_LABEL,
  },
  {
    name: "APPLICATION_STATUS_LABEL",
    file: "src/components/journey/journey-labels.ts",
    set: APPLICATION_STATUS_LABEL,
  },
  {
    name: "VISA_NOTICE",
    file: "src/server/domain/visa-guidance.ts",
    set: VISA_NOTICE,
  },
  {
    name: "VISA_NOTICE_NO_SOURCE",
    file: "src/server/domain/visa-guidance.ts",
    set: VISA_NOTICE_NO_SOURCE,
  },
];
