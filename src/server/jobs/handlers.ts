import { and, count, eq, inArray, lt, sql } from "drizzle-orm";

import { DEFAULT_DAILY_TOKEN_LIMIT } from "@/server/ai/gateway";
import { db } from "@/server/db/client";
import {
  aiAgentExecutions,
  aiAgentJobs,
  aiAgents,
  aiModelUsage,
  complaints,
  courses,
  knowledgeArticles,
  marketingDrafts,
  schools,
  supportCases,
} from "@/server/db/schema";
import { MARKETING_LIMITS } from "@/server/domain/marketing";
import {
  VISA_KEY_PREFIX,
  VISA_STALE_DAYS,
  isVisaArticleStale,
} from "@/server/domain/visa-guidance";
import {
  dailyTokenLimitIsInvalid,
  publicEnv,
  emailSettings,
  securityLogKey,
  serverEnv,
  vercelEnvironment,
} from "@/lib/env";
import { AgentFindingService } from "@/server/services/agent-finding.service";
import { CareTaskService } from "@/server/services/care-task.service";
import { executions, runtimeActor } from "@/server/services/ai-agent-inprocess";

import type { JobContext, JobHandler, JobResult } from "./types";

/**
 * The scheduled checks (D-0046). Each is deterministic: it reads the database,
 * decides by plain rules, and records what it found as a FINDING with its
 * evidence. None calls a model, sends a message, or changes a business record.
 * A check that finds nothing says so and settles any finding that is no longer
 * true, so the list of open findings is the list of problems that exist now.
 */

const findings = new AgentFindingService();

const HOUR = 60 * 60 * 1000;

function ago(now: Date, ms: number): Date {
  return new Date(now.getTime() - ms);
}

function stop(signal: AbortSignal): void {
  signal.throwIfAborted();
}

// --- platform maintenance (no business agent) --------------------------------

export const checkConfiguration: JobHandler = {
  kind: "system.check-configuration",
  agentKey: null,
  description: "Check that the deployment has the configuration it needs.",
  async run({ actor, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    const env = serverEnv();
    const active: string[] = [];
    const raise = async (
      key: string,
      severity: "info" | "low" | "medium" | "high",
      title: string,
      detail: string,
    ) => {
      active.push(key);
      await findings.raise(actor, {
        kind: "config",
        severity,
        title,
        detail,
        dedupeKey: key,
        evidence: {},
      });
    };

    const hasKey = Boolean(env.GEMINI_API_KEY);
    const hasModel = Boolean(env.GEMINI_MODEL);
    if (!hasKey || !hasModel) {
      await raise(
        "config:gemini",
        "medium",
        "Gemini is not configured",
        "GEMINI_API_KEY and GEMINI_MODEL must both be set for agents to use a model. Until then they use plain wording and say so.",
      );
    } else if (!env.GEMINI_DAILY_TOKEN_LIMIT) {
      await raise(
        "config:gemini-budget",
        "info",
        "Gemini is on the built-in daily token limit",
        dailyTokenLimitIsInvalid()
          ? `GEMINI_DAILY_TOKEN_LIMIT is set but not a valid number (1,000 to 1,000,000,000); ${DEFAULT_DAILY_TOKEN_LIMIT.toLocaleString("en-US")} applies. Correct the value to choose a limit on purpose.`
          : `No GEMINI_DAILY_TOKEN_LIMIT is set, so ${DEFAULT_DAILY_TOKEN_LIMIT.toLocaleString("en-US")} tokens a day apply. Set the variable to choose a different limit on purpose.`,
      );
    }
    if (!env.AI_AGENTS_ENABLED) {
      await raise(
        "config:agents-off",
        "info",
        "The in-process agents are switched off",
        "AI_AGENTS_ENABLED is not true, so the advisor, support and the other agents built into the website refuse requests and are not marked connected. Set it to true to switch them on.",
      );
    }
    if (vercelEnvironment() === "production") {
      if (new URL(publicEnv.NEXT_PUBLIC_APP_URL).hostname === "localhost") {
        await raise(
          "config:app-url",
          "medium",
          "The public app URL is not set",
          "NEXT_PUBLIC_APP_URL resolves to localhost in production, so links in emails and metadata would be wrong.",
        );
      }
      const mail = emailSettings();
      if (mail.mode === "disabled") {
        await raise(
          "config:email",
          "high",
          mail.reason === "invalid"
            ? "Email settings are invalid"
            : "Email is not configured",
          mail.reason === "invalid"
            ? "RESEND_API_KEY, EMAIL_FROM or EMAIL_REPLY_TO is set but not usable, so no email is sent: no password reset, no verification, no notices. Check the key starts with re_ and the sender is an address on a domain verified in Resend."
            : "RESEND_API_KEY and EMAIL_FROM are not set, so no email is sent: no password reset, no verification, no notices.",
        );
      }
      if (!securityLogKey()) {
        await raise(
          "config:security-log-key",
          "low",
          "The security log key is not set",
          "Without SECURITY_LOG_KEY, digests in the security log do not match across instances.",
        );
      }
    }

    const resolved = await findings.settle(actor, "config", active);
    return {
      summary: `${active.length} configuration problem(s) open, ${resolved} cleared.`,
    };
  },
};

export const reviewFailedExecutions: JobHandler = {
  kind: "system.review-failed-executions",
  agentKey: null,
  description: "Look for agents whose tasks keep failing.",
  async run({ actor, now, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    const rows = await db()
      .select({ agentKey: aiAgents.key, n: count() })
      .from(aiAgentExecutions)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentExecutions.agentId))
      .where(
        and(
          eq(aiAgentExecutions.status, "failed"),
          sql`${aiAgentExecutions.finishedAt} > ${ago(now, 24 * HOUR)}`,
        ),
      )
      .groupBy(aiAgents.key);

    const active: string[] = [];
    for (const row of rows) {
      if (row.n < 3) continue;
      const key = `failed-executions:${row.agentKey}`;
      active.push(key);
      await findings.raise(actor, {
        agentKey: row.agentKey,
        kind: "failed-executions",
        severity: row.n >= 10 ? "high" : "medium",
        title: `${row.n} failed tasks in 24 hours`,
        detail:
          "This agent has failed several tasks recently. Open its history in the Control Room and read the error summaries before retrying.",
        dedupeKey: key,
        evidence: { failedLast24h: row.n },
      });
    }
    const resolved = await findings.settle(actor, "failed-executions", active);
    return {
      summary: `${active.length} agent(s) with repeated failures, ${resolved} cleared.`,
    };
  },
};

export const recoverStalledExecutions: JobHandler = {
  kind: "system.recover-stalled-executions",
  agentKey: null,
  description: "Close tasks that stopped reporting.",
  async run({ now, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    // Waiting for a person is legitimate and can be long; silence is not.
    const stalled = await db()
      .select({
        id: aiAgentExecutions.id,
        status: aiAgentExecutions.status,
        agentKey: aiAgents.key,
      })
      .from(aiAgentExecutions)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentExecutions.agentId))
      .where(
        and(
          inArray(aiAgentExecutions.status, ["queued", "running"]),
          lt(aiAgentExecutions.lastEventAt, ago(now, 30 * 60 * 1000)),
        ),
      )
      .limit(50);
    let closed = 0;
    for (const item of stalled) {
      stop(signal);
      try {
        await executions.fail(runtimeActor(item.agentKey), item.id, {
          error:
            "Closed by the worker: no report for 30 minutes, so it is treated as abandoned.",
        });
        closed += 1;
      } catch {
        // It finished or moved on between the read and the write: fine.
      }
    }
    return { summary: `${closed} stalled task(s) closed.` };
  },
};

export const pruneHistory: JobHandler = {
  kind: "system.prune-history",
  agentKey: null,
  description: "Remove old finished jobs and model-usage rows.",
  async run({ now, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    const doneJobs = await db()
      .delete(aiAgentJobs)
      .where(
        and(
          inArray(aiAgentJobs.status, ["succeeded", "cancelled"]),
          lt(aiAgentJobs.finishedAt, ago(now, 30 * 24 * HOUR)),
        ),
      )
      .returning({ id: aiAgentJobs.id });
    const failedJobs = await db()
      .delete(aiAgentJobs)
      .where(
        and(
          eq(aiAgentJobs.status, "failed"),
          lt(aiAgentJobs.finishedAt, ago(now, 90 * 24 * HOUR)),
        ),
      )
      .returning({ id: aiAgentJobs.id });
    const usage = await db()
      .delete(aiModelUsage)
      .where(lt(aiModelUsage.createdAt, ago(now, 90 * 24 * HOUR)))
      .returning({ id: aiModelUsage.id });
    return {
      summary: `Removed ${doneJobs.length + failedJobs.length} old job(s) and ${usage.length} usage row(s).`,
    };
  },
};

// --- business agents ---------------------------------------------------------

export const reviewOverdueComplaints: JobHandler = {
  kind: "complaints.review-overdue",
  agentKey: "complaints",
  description: "Find complaints that have waited too long for a person.",
  async run({ actor, now, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    const open = inArray(complaints.status, ["new", "triaged", "in_progress"]);
    // Urgent: 4 hours. Anything: 48 hours. Escalated and unowned: 2 hours.
    const rows = await db()
      .select({
        reference: complaints.reference,
        severity: complaints.severity,
        escalated: complaints.escalated,
        assigned: complaints.assignedToUserId,
        createdAt: complaints.createdAt,
      })
      .from(complaints)
      .where(open)
      .limit(500);

    const overdue = rows.filter((c) => {
      const age = now.getTime() - c.createdAt.getTime();
      if (c.severity === "urgent" && age > 4 * HOUR) return true;
      if (c.escalated && !c.assigned && age > 2 * HOUR) return true;
      return age > 48 * HOUR;
    });
    const urgent = overdue.filter((c) => c.severity === "urgent");
    const active: string[] = [];
    if (overdue.length > 0) {
      active.push("complaints:overdue");
      await findings.raise(actor, {
        agentKey: "complaints",
        kind: "complaints-overdue",
        severity: urgent.length > 0 ? "high" : "medium",
        title: `${overdue.length} complaint(s) are overdue`,
        detail:
          "These complaints have waited past their target. Open /admin/complaints and assign or resolve them. A complaint is not resolved until staff write a note.",
        dedupeKey: "complaints:overdue",
        // References only. The complaint text never leaves its table.
        evidence: {
          overdue: overdue.length,
          urgent: urgent.length,
          references: overdue.slice(0, 20).map((c) => c.reference),
        },
      });
    }
    const resolved = await findings.settle(actor, "complaints-overdue", active);
    return {
      summary: `${overdue.length} overdue complaint(s) (${urgent.length} urgent), ${resolved} finding(s) cleared.`,
    };
  },
};

export const reviewStaleSupportCases: JobHandler = {
  kind: "support.review-stale-cases",
  agentKey: "omnichannel-support",
  description: "Find support requests nobody has picked up.",
  async run({ actor, now, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    const rows = await db()
      .select({ reference: supportCases.reference })
      .from(supportCases)
      .where(
        and(
          eq(supportCases.status, "open"),
          lt(supportCases.createdAt, ago(now, 24 * HOUR)),
        ),
      )
      .limit(200);
    const active: string[] = [];
    if (rows.length > 0) {
      active.push("support:stale-open");
      await findings.raise(actor, {
        agentKey: "omnichannel-support",
        kind: "support-stale",
        severity: rows.length >= 10 ? "high" : "medium",
        title: `${rows.length} support request(s) open for over a day`,
        detail:
          "Customers are waiting. Open /admin/support to answer or assign them.",
        dedupeKey: "support:stale-open",
        evidence: {
          open: rows.length,
          references: rows.slice(0, 20).map((c) => c.reference),
        },
      });
    }
    const resolved = await findings.settle(actor, "support-stale", active);
    return {
      summary: `${rows.length} stale support request(s), ${resolved} finding(s) cleared.`,
    };
  },
};

export const scanCatalogueQuality: JobHandler = {
  kind: "pricing-data.quality-scan",
  agentKey: "pricing-data",
  description: "Check published schools and courses for gaps and duplicates.",
  async run({ actor, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    const active: string[] = [];
    const raise = async (
      key: string,
      severity: "low" | "medium",
      title: string,
      detail: string,
      slugs: string[],
    ) => {
      active.push(key);
      await findings.raise(actor, {
        agentKey: "pricing-data",
        kind: "catalogue-quality",
        severity,
        title,
        detail,
        dedupeKey: key,
        evidence: { count: slugs.length, slugs: slugs.slice(0, 20) },
      });
    };

    const noCourses = await db()
      .select({ slug: schools.slug })
      .from(schools)
      .where(
        and(
          eq(schools.status, "published"),
          sql`not exists (select 1 from ${courses} where ${courses.schoolId} = ${schools.id} and ${courses.status} = 'published')`,
        ),
      );
    if (noCourses.length > 0) {
      await raise(
        "catalogue:school-without-courses",
        "medium",
        `${noCourses.length} published school(s) have no published course`,
        "A school with no course cannot be recommended or applied to. Publish a course or unpublish the school.",
        noCourses.map((s) => s.slug),
      );
    }
    stop(signal);

    const incomplete = await db()
      .select({ slug: schools.slug })
      .from(schools)
      .where(
        and(
          eq(schools.status, "published"),
          sql`(${schools.summary} is null or ${schools.description} is null or ${schools.websiteUrl} is null)`,
        ),
      );
    if (incomplete.length > 0) {
      await raise(
        "catalogue:school-incomplete",
        "low",
        `${incomplete.length} published school(s) lack a summary, description or website`,
        "Incomplete records give families less to decide with. Ask the school or edit the record.",
        incomplete.map((s) => s.slug),
      );
    }
    stop(signal);

    const duplicates = await db()
      .select({
        name: sql<string>`lower(btrim(${schools.name}))`,
        cityId: schools.cityId,
        n: count(),
      })
      .from(schools)
      .groupBy(sql`lower(btrim(${schools.name}))`, schools.cityId)
      .having(sql`count(*) > 1`);
    if (duplicates.length > 0) {
      await raise(
        "catalogue:duplicate-school",
        "medium",
        `${duplicates.length} school name(s) appear more than once in the same city`,
        "Possible duplicate records. Compare them in the admin tools and archive the extra one.",
        duplicates.map((d) => d.name),
      );
    }
    stop(signal);

    const freeCourses = await db()
      .select({ slug: courses.slug })
      .from(courses)
      .where(
        and(eq(courses.status, "published"), eq(courses.priceAmountMinor, 0)),
      );
    if (freeCourses.length > 0) {
      await raise(
        "catalogue:zero-price-course",
        "medium",
        `${freeCourses.length} published course(s) have a price of zero`,
        "A zero price is almost always a missing price. Check the quote before families see it.",
        freeCourses.map((c) => c.slug),
      );
    }

    const resolved = await findings.settle(actor, "catalogue-quality", active);
    return {
      summary: `${active.length} data-quality finding(s) open, ${resolved} cleared.`,
    };
  },
};

export const reviewVisaKnowledge: JobHandler = {
  kind: "visa.review-knowledge",
  agentKey: "visa",
  description:
    "Check that verified, sourced visa guidance exists and has been re-checked lately.",
  async run({ actor, now, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    // Reads articles and raises findings. It edits no article and answers no one.
    const rows = await db()
      .select({
        key: knowledgeArticles.key,
        verifiedAt: knowledgeArticles.verifiedAt,
      })
      .from(knowledgeArticles)
      .where(
        and(
          eq(knowledgeArticles.status, "verified"),
          eq(knowledgeArticles.audience, "public"),
          sql`${knowledgeArticles.key} like ${`${VISA_KEY_PREFIX}%`}`,
          sql`${knowledgeArticles.sourceUrl} is not null`,
        ),
      )
      .limit(500);
    const active: string[] = [];
    if (rows.length === 0) {
      active.push("visa:no-guidance");
      await findings.raise(actor, {
        agentKey: "visa",
        kind: "visa-knowledge",
        severity: "medium",
        title: "No verified visa guidance exists yet",
        detail:
          "The Visa agent will tell every visitor it has no verified source. In /admin/knowledge, add public articles whose key starts with visa-, each citing an official source page, and verify them.",
        dedupeKey: "visa:no-guidance",
        evidence: { articles: 0 },
      });
    }
    const stale = rows.filter(
      (r) => r.verifiedAt && isVisaArticleStale(r.verifiedAt, now),
    );
    if (stale.length > 0) {
      active.push("visa:stale");
      await findings.raise(actor, {
        agentKey: "visa",
        kind: "visa-knowledge",
        severity: "medium",
        title: `${stale.length} visa article(s) were last verified over ${VISA_STALE_DAYS} days ago`,
        detail:
          "Visa rules change. Check each against its official source page, edit if needed, and verify it again.",
        dedupeKey: "visa:stale",
        evidence: {
          count: stale.length,
          keys: stale.slice(0, 20).map((r) => r.key),
        },
      });
    }
    const resolved = await findings.settle(actor, "visa-knowledge", active);
    return {
      summary: `${rows.length} verified visa article(s), ${stale.length} stale, ${resolved} finding(s) cleared.`,
    };
  },
};

export const reviewMarketingDrafts: JobHandler = {
  kind: "marketing.review-drafts",
  agentKey: "marketing",
  description:
    "Find marketing drafts that have waited too long for a person to decide or post.",
  async run({ actor, now, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    // Reads drafts and raises a finding. It approves, edits and posts nothing.
    const cutoff = new Date(now.getTime() - MARKETING_LIMITS.staleHours * HOUR);
    const waiting = await db()
      .select({
        reference: marketingDrafts.reference,
        status: marketingDrafts.status,
      })
      .from(marketingDrafts)
      .where(
        and(
          inArray(marketingDrafts.status, ["draft", "approved"]),
          lt(marketingDrafts.updatedAt, cutoff),
        ),
      )
      .limit(200);
    const active: string[] = [];
    if (waiting.length > 0) {
      active.push("marketing:waiting");
      await findings.raise(actor, {
        agentKey: "marketing",
        kind: "marketing-waiting",
        severity: "low",
        title: `${waiting.length} marketing draft(s) have waited over ${MARKETING_LIMITS.staleHours} hours`,
        detail:
          "Open /admin/marketing to approve, reject, or mark approved copy as posted. Nothing is ever posted for you.",
        dedupeKey: "marketing:waiting",
        evidence: {
          count: waiting.length,
          references: waiting.slice(0, 20).map((d) => d.reference),
        },
      });
    }
    const resolved = await findings.settle(actor, "marketing-waiting", active);
    return {
      summary: `${waiting.length} draft(s) waiting over ${MARKETING_LIMITS.staleHours} hours, ${resolved} finding(s) cleared.`,
    };
  },
};

export const reviewJourneys: JobHandler = {
  kind: "student-care.review-journeys",
  agentKey: "student-care",
  description:
    "Open a care task when a journey step has stalled or stayed blocked.",
  async run({ actor, now, signal }: JobContext): Promise<JobResult> {
    stop(signal);
    // Tasks only: it contacts nobody and changes no application (D-0048).
    const result = await new CareTaskService().scan(actor, now);
    return {
      summary: `${result.opened} care task(s) opened, ${result.movedOn} closed because the stage moved on, ${result.open} open.`,
    };
  },
};
