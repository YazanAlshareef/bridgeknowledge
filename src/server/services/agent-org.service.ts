import { count, eq, notInArray, sql } from "drizzle-orm";
import { z } from "zod";

import {
  requireAgentAdmin,
  requireAgentMonitoringReader,
} from "@/server/auth/ai-agent-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { aiAgentTasks, aiAgents } from "@/server/db/schema";
import {
  AGENT_DEPARTMENTS,
  AGENT_TIERS,
  buildOrgChart,
  placementProblem,
  toolListClashes,
  wouldCreateCycle,
  type AgentDepartment,
  type AgentTier,
  type OrgChart,
} from "@/server/domain/agent-org";
import { trackStateOf, type TrackState } from "@/server/domain/agent-track";
import { conflict, notFound, validationFailed } from "@/server/errors";
import {
  AiAgentRegistryService,
  type AiAgentSummary,
} from "@/server/services/ai-agent-registry.service";
import {
  LIMITS,
  findAgentByKey,
  parseOrFail,
  recordEvent,
  zText,
  zToolKey,
} from "@/server/services/ai-agent-shared";

/**
 * The organisation chart: which agent sits where (D-0051).
 *
 * Reading is for administrators and the runtime; changing where an agent sits,
 * or what it is forbidden to do, is an administrator's alone. The database
 * enforces the same shape rules (a lead reports to the executive, no loops), so
 * a bug here cannot produce a chart the rules forbid.
 */

export interface OrgAgentView extends AiAgentSummary {
  tier: AgentTier;
  department: AgentDepartment | null;
  parentKey: string | null;
  prohibitedActions: string[];
  /** Tasks assigned to it that are not finished. */
  openTasks: number;
  /** Where its car sits on the Control Room race track (D-0063); real state only. */
  track: TrackState;
}

export interface OrgRoster {
  agents: OrgAgentView[];
  chart: OrgChart;
}

const placeSchema = z
  .object({
    tier: z.enum(AGENT_TIERS),
    department: z.enum(AGENT_DEPARTMENTS).nullable(),
    parentKey: zText(LIMITS.key).nullable(),
  })
  .strict();

const prohibitSchema = z
  .object({ prohibitedActions: z.array(zToolKey).max(100) })
  .strict();

const HIERARCHY_LOCK = "bridgeknowledge:agent-hierarchy";

export class AgentOrgService {
  async roster(actor: Actor): Promise<OrgRoster> {
    requireAgentMonitoringReader(actor);
    const summaries = await new AiAgentRegistryService().list(actor);
    const rows = await db()
      .select({
        id: aiAgents.id,
        tier: aiAgents.tier,
        department: aiAgents.department,
        parentAgentId: aiAgents.parentAgentId,
        prohibitedActions: aiAgents.prohibitedActions,
      })
      .from(aiAgents);
    const open = await db()
      .select({ agentId: aiAgentTasks.assigneeAgentId, n: count() })
      .from(aiAgentTasks)
      .where(notInArray(aiAgentTasks.status, ["done", "failed", "cancelled"]))
      .groupBy(aiAgentTasks.assigneeAgentId);

    const keyById = new Map(summaries.map((s) => [s.id, s.key]));
    const now = new Date();
    const agents: OrgAgentView[] = summaries.flatMap((summary) => {
      const row = rows.find((r) => r.id === summary.id);
      if (!row) return [];
      return [
        {
          ...summary,
          tier: row.tier,
          department: row.department,
          parentKey: row.parentAgentId
            ? (keyById.get(row.parentAgentId) ?? null)
            : null,
          prohibitedActions: row.prohibitedActions,
          openTasks: open.find((o) => o.agentId === summary.id)?.n ?? 0,
          track: trackStateOf(summary, now),
        },
      ];
    });
    const chart = buildOrgChart(
      agents.map((a) => ({
        id: a.id,
        key: a.key,
        tier: a.tier,
        department: a.department,
        parentId: rows.find((r) => r.id === a.id)?.parentAgentId ?? null,
      })),
    );
    return { agents, chart };
  }

  /** Put an agent in the organisation, or move it. Administrators only. */
  async place(actor: Actor, key: string, params: unknown): Promise<OrgRoster> {
    const admin = requireAgentAdmin(actor);
    const input = parseOrFail(
      placeSchema,
      params,
      'Send { "tier", "department", "parentKey" }.',
    );
    await db().transaction(async (tx) => {
      // One placement at a time: two moves checked against the same chart could
      // each be fine alone and loop together. The trigger takes the same lock.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${HIERARCHY_LOCK}))`,
      );
      const agent = await findAgentByKey(tx, key);
      const parent = input.parentKey
        ? await findAgentByKey(tx, input.parentKey)
        : null;
      const problem = placementProblem(
        { tier: input.tier, department: input.department },
        parent ? { tier: parent.tier, department: parent.department } : null,
      );
      if (problem) throw validationFailed(problem);
      if (parent) {
        const all = await tx
          .select({ id: aiAgents.id, parent: aiAgents.parentAgentId })
          .from(aiAgents);
        const parentOf = new Map(all.map((a) => [a.id, a.parent]));
        if (wouldCreateCycle(agent.id, parent.id, parentOf)) {
          throw conflict("That would make the chart loop back on itself.");
        }
      }
      await tx
        .update(aiAgents)
        .set({
          tier: input.tier,
          department: input.department,
          parentAgentId: parent?.id ?? null,
          updatedAt: sql`now()`,
        })
        .where(eq(aiAgents.id, agent.id));
      await recordEvent(tx, {
        agentId: agent.id,
        actorUserId: admin.userId,
        type: "agent.config_changed",
        summary: `Placed as ${input.tier}${input.department ? ` in ${input.department}` : ""}${parent ? ` under ${parent.key}` : ""}.`,
        data: {
          tier: input.tier,
          department: input.department,
          parentKey: input.parentKey,
        },
      });
    });
    return this.roster(actor);
  }

  /** What an agent must never do. Wins over anything it is permitted. */
  async setProhibitedActions(
    actor: Actor,
    key: string,
    params: unknown,
  ): Promise<OrgAgentView> {
    const admin = requireAgentAdmin(actor);
    const { prohibitedActions } = parseOrFail(
      prohibitSchema,
      params,
      'Send { "prohibitedActions": string[] }.',
    );
    await db().transaction(async (tx) => {
      const agent = await findAgentByKey(tx, key);
      const clashes = toolListClashes(agent.permittedTools, prohibitedActions);
      if (clashes.length > 0) {
        throw conflict(
          `These are permitted, so they cannot also be prohibited: ${clashes.join(", ")}.`,
        );
      }
      await tx
        .update(aiAgents)
        .set({ prohibitedActions, updatedAt: sql`now()` })
        .where(eq(aiAgents.id, agent.id));
      await recordEvent(tx, {
        agentId: agent.id,
        actorUserId: admin.userId,
        type: "agent.config_changed",
        summary: `Prohibited actions set (${prohibitedActions.length}).`,
        data: { prohibitedActions },
      });
    });
    const { agents } = await this.roster(actor);
    const view = agents.find((a) => a.key === key);
    if (!view) throw notFound("Agent not found.");
    return view;
  }
}
