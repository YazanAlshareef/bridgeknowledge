import { systemActor } from "@/server/auth/context";
import {
  AgentJobService,
  type ScheduleDefinition,
} from "@/server/services/agent-jobs.service";
import { AgentWorkerService } from "@/server/services/agent-worker.service";

import {
  checkConfiguration,
  pruneHistory,
  recoverStalledExecutions,
  reviewFailedExecutions,
  reviewJourneys,
  reviewMarketingDrafts,
  reviewOverdueComplaints,
  reviewStaleSupportCases,
  reviewVisaKnowledge,
  scanCatalogueQuality,
} from "./handlers";
import type { JobHandler } from "./types";

/**
 * Every job the platform can run, and the schedules that start them (D-0046).
 * Adding an agent's background work is two edits here: its handler, and a
 * schedule if it should recur. Intervals are deliberately slow; every one is
 * deterministic and cheap, and an administrator can disable any of them.
 */

export const JOB_HANDLERS: readonly JobHandler[] = [
  checkConfiguration,
  reviewFailedExecutions,
  recoverStalledExecutions,
  pruneHistory,
  reviewOverdueComplaints,
  reviewStaleSupportCases,
  scanCatalogueQuality,
  reviewJourneys,
  reviewVisaKnowledge,
  reviewMarketingDrafts,
];

const MINUTE = 60;
const HOUR = 60 * MINUTE;

export const DEFAULT_SCHEDULES: readonly ScheduleDefinition[] = [
  {
    key: "system.recover-stalled-executions",
    kind: "system.recover-stalled-executions",
    description: "Close agent tasks that stopped reporting for 30 minutes.",
    intervalSeconds: 10 * MINUTE,
    timeoutSeconds: 30,
  },
  {
    key: "system.review-failed-executions",
    kind: "system.review-failed-executions",
    description: "Raise a finding when an agent keeps failing.",
    intervalSeconds: HOUR,
    timeoutSeconds: 30,
  },
  {
    key: "system.check-configuration",
    kind: "system.check-configuration",
    description: "Check the deployment for missing configuration.",
    intervalSeconds: 6 * HOUR,
    timeoutSeconds: 30,
  },
  {
    key: "complaints.review-overdue",
    agentKey: "complaints",
    kind: "complaints.review-overdue",
    description: "Find complaints that have waited too long for a person.",
    intervalSeconds: HOUR,
    timeoutSeconds: 45,
  },
  {
    key: "support.review-stale-cases",
    agentKey: "omnichannel-support",
    kind: "support.review-stale-cases",
    description: "Find support requests open for over a day.",
    intervalSeconds: 2 * HOUR,
    timeoutSeconds: 45,
  },
  {
    key: "pricing-data.quality-scan",
    agentKey: "pricing-data",
    kind: "pricing-data.quality-scan",
    description: "Scan published schools and courses for gaps and duplicates.",
    intervalSeconds: 24 * HOUR,
    timeoutSeconds: 60,
  },
  {
    key: "student-care.review-journeys",
    agentKey: "student-care",
    kind: "student-care.review-journeys",
    description:
      "Open a care task when a journey step has stalled or stayed blocked.",
    intervalSeconds: 2 * HOUR,
    timeoutSeconds: 45,
  },
  {
    key: "visa.review-knowledge",
    agentKey: "visa",
    kind: "visa.review-knowledge",
    description:
      "Check that verified, sourced visa guidance exists and has been re-checked lately.",
    intervalSeconds: 24 * HOUR,
    timeoutSeconds: 45,
  },
  {
    key: "marketing.review-drafts",
    agentKey: "marketing",
    kind: "marketing.review-drafts",
    description:
      "Find marketing drafts that have waited too long for a person to decide or post.",
    intervalSeconds: 6 * HOUR,
    timeoutSeconds: 45,
  },
  {
    key: "system.prune-history",
    kind: "system.prune-history",
    description:
      "Remove finished jobs older than 30 days and usage older than 90.",
    intervalSeconds: 24 * HOUR,
    timeoutSeconds: 60,
  },
];

export function handlerMap(
  handlers: readonly JobHandler[] = JOB_HANDLERS,
): Map<string, JobHandler> {
  return new Map(handlers.map((handler) => [handler.kind, handler]));
}

/** The production worker. */
export function createWorker(): AgentWorkerService {
  return new AgentWorkerService(handlerMap());
}

/** Make sure every default schedule exists. Cheap and idempotent. */
export async function ensureDefaultSchedules(
  jobs: AgentJobService = new AgentJobService(),
): Promise<void> {
  const actor = systemActor("worker");
  for (const schedule of DEFAULT_SCHEDULES) {
    await jobs.ensureSchedule(actor, schedule);
  }
}
