import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, it } from "vitest";

import { db } from "@/server/db/client";

import {
  createAdmin,
  createTestAgent,
  expectDbRefusal,
  purgeTestData,
} from "./ai-agents-kit";

/**
 * The database refuses contradictory AI agent data even when no service is
 * involved (D-0004). Raw SQL on purpose: each case names the constraint that
 * must be the one to say no, so a typo cannot make a test pass for the wrong
 * reason.
 */

let agentId: string;
let adminId: string;
beforeAll(async () => {
  agentId = (await createTestAgent()).id;
  adminId = (await createAdmin()).userId;
});
afterAll(purgeTestData);

const run = (statement: ReturnType<typeof sql>) => () =>
  db().execute(statement);

/** A plain queued execution, the starting point for most cases. */
async function execution() {
  const id = randomUUID();
  await db().execute(
    sql`insert into ai_agent_executions (id, agent_id, task_description) values (${id}, ${agentId}, 'x')`,
  );
  return id;
}

describe("ai_agents", () => {
  it("refuses a malformed key", async () => {
    for (const key of [
      "Visa",
      "has space",
      "-leading",
      "trailing-",
      "double--dash",
      "",
    ]) {
      await expectDbRefusal(
        run(
          sql`insert into ai_agents (key, name_en, name_ar, purpose_en, purpose_ar) values (${key}, 'n', 'ن', 'p', 'غ')`,
        ),
        "ai_agents_key_format",
      );
    }
  });

  it("refuses 'connected' without a connection time: the one status that claims a runtime needs one", async () => {
    await expectDbRefusal(
      run(sql`insert into ai_agents (key, name_en, name_ar, purpose_en, purpose_ar, implementation_status)
              values (${`c-${randomUUID().slice(0, 6)}`}, 'n', 'ن', 'p', 'غ', 'connected')`),
      "ai_agents_connected_has_runtime",
    );
  });

  it("refuses a disabled agent that does not remember what it was, and the reverse", async () => {
    await expectDbRefusal(
      run(
        sql`update ai_agents set implementation_status = 'disabled' where id = ${agentId}`,
      ),
      "ai_agents_disabled_consistent",
    );
    await expectDbRefusal(
      run(sql`update ai_agents set disabled_at = now() where id = ${agentId}`),
      "ai_agents_disabled_consistent",
    );
    await expectDbRefusal(
      run(
        sql`update ai_agents set implementation_status = 'disabled', disabled_at = now(), previous_implementation_status = 'disabled' where id = ${agentId}`,
      ),
      "ai_agents_disabled_consistent",
    );
  });

  it("refuses 'paused' without a time and a requested pause without its time", async () => {
    await expectDbRefusal(
      run(
        sql`update ai_agents set control_state = 'paused' where id = ${agentId}`,
      ),
      "ai_agents_pause_consistent",
    );
    await expectDbRefusal(
      run(
        sql`update ai_agents set control_state = 'pause_requested' where id = ${agentId}`,
      ),
      "ai_agents_pause_consistent",
    );
  });
});

describe("ai_agent_executions", () => {
  it("is finished exactly when it is in a terminal state", async () => {
    const id = await execution();
    await expectDbRefusal(
      run(
        sql`update ai_agent_executions set status = 'cancelled' where id = ${id}`,
      ),
      "ai_agent_executions_finished_iff_terminal",
    );
    await expectDbRefusal(
      run(
        sql`update ai_agent_executions set finished_at = now() where id = ${id}`,
      ),
      "ai_agent_executions_finished_iff_terminal",
    );
  });

  it("cannot be running or succeeded without having started", async () => {
    const id = await execution();
    await expectDbRefusal(
      run(
        sql`update ai_agent_executions set status = 'running' where id = ${id}`,
      ),
      "ai_agent_executions_started_when_running",
    );
  });

  it("cannot fail without an error", async () => {
    const id = await execution();
    await expectDbRefusal(
      run(
        sql`update ai_agent_executions set status = 'failed', finished_at = now() where id = ${id}`,
      ),
      "ai_agent_executions_failed_has_error",
    );
  });

  it("progress is both numbers or neither, and never beyond its total", async () => {
    const id = await execution();
    for (const set of [
      sql`progress_current = 1`,
      sql`progress_total = 4`,
      sql`progress_current = 5, progress_total = 4`,
      sql`progress_current = -1, progress_total = 4`,
      sql`progress_current = 0, progress_total = 0`,
    ]) {
      await expectDbRefusal(
        run(sql`update ai_agent_executions set ${set} where id = ${id}`),
        "ai_agent_executions_progress_both_or_neither",
      );
    }
  });

  it("only waits on an approval while it is waiting for approval, and says so when it is", async () => {
    const id = await execution();
    await expectDbRefusal(
      run(
        sql`update ai_agent_executions set waiting_on = 'tool' where id = ${id}`,
      ),
      "ai_agent_executions_waiting_consistent",
    );
    await expectDbRefusal(
      run(
        sql`update ai_agent_executions set status = 'waiting_approval', started_at = now(), waiting_on = 'tool' where id = ${id}`,
      ),
      "ai_agent_executions_waiting_consistent",
    );
  });

  it("a retry is attempt 2 or more and points back; a first attempt points nowhere", async () => {
    const first = await execution();
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_executions (agent_id, task_description, attempt) values (${agentId}, 'x', 2)`,
      ),
      "ai_agent_executions_retry_consistent",
    );
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_executions (agent_id, task_description, attempt, retry_of_execution_id) values (${agentId}, 'x', 1, ${first})`,
      ),
      "ai_agent_executions_retry_consistent",
    );
  });

  it("an attempt can be retried only once", async () => {
    const first = await execution();
    await db().execute(
      sql`insert into ai_agent_executions (agent_id, task_description, attempt, retry_of_execution_id) values (${agentId}, 'x', 2, ${first})`,
    );
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_executions (agent_id, task_description, attempt, retry_of_execution_id) values (${agentId}, 'x', 2, ${first})`,
      ),
      "ai_agent_executions_retry_of_uidx",
    );
  });

  it("one task has one execution per attempt number", async () => {
    await db().execute(
      sql`insert into ai_agent_executions (agent_id, task_id, task_description) values (${agentId}, 'dup-1', 'x')`,
    );
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_executions (agent_id, task_id, task_description) values (${agentId}, 'dup-1', 'x')`,
      ),
      "ai_agent_executions_task_attempt_uidx",
    );
  });

  it("usage is both token counts or neither, never negative, and a cost needs tokens", async () => {
    const id = await execution();
    for (const set of [
      sql`input_tokens = 5`,
      sql`input_tokens = -1, output_tokens = 1`,
      sql`estimated_cost_micro_usd = 100`,
      sql`input_tokens = 5, output_tokens = 5, estimated_cost_micro_usd = -1`,
    ]) {
      await expectDbRefusal(
        run(sql`update ai_agent_executions set ${set} where id = ${id}`),
        "ai_agent_executions_usage_valid",
      );
    }
  });

  it("cannot be deleted while it has history (restrict, not cascade)", async () => {
    const id = await execution();
    await db().execute(
      sql`insert into ai_agent_events (agent_id, execution_id, type) values (${agentId}, ${id}, 'task.created')`,
    );
    await expectDbRefusal(
      run(sql`delete from ai_agent_executions where id = ${id}`),
      "ai_agent_events_execution_id_ai_agent_executions_id_fk",
    );
  });
});

describe("ai_agent_events", () => {
  it("a tool event must name the tool, and an executed tool must say how it went", async () => {
    const id = await execution();
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_events (agent_id, execution_id, type) values (${agentId}, ${id}, 'tool.requested')`,
      ),
      "ai_agent_events_tool_has_key",
    );
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_events (agent_id, execution_id, type, tool_key) values (${agentId}, ${id}, 'tool.executed', 'content.draft')`,
      ),
      "ai_agent_events_executed_has_outcome",
    );
  });

  it("a task or approval event belongs to an execution; only agent events may stand alone", async () => {
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_events (agent_id, type) values (${agentId}, 'task.started')`,
      ),
      "ai_agent_events_task_has_execution",
    );
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_events (agent_id, type) values (${agentId}, 'approval.requested')`,
      ),
      "ai_agent_events_task_has_execution",
    );
    await db().execute(
      sql`insert into ai_agent_events (agent_id, type) values (${agentId}, 'agent.paused')`,
    );
  });

  it("refuses an event type outside the vocabulary", async () => {
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_events (agent_id, type) values (${agentId}, 'agent.exploded')`,
      ),
      "ai_agent_event_type",
    );
  });
});

describe("ai_agent_approvals", () => {
  async function approval() {
    const executionId = await execution();
    const id = randomUUID();
    await db().execute(
      sql`insert into ai_agent_approvals (id, agent_id, execution_id, action_key, description, expires_at)
          values (${id}, ${agentId}, ${executionId}, 'refund.issue', 'd', now() + interval '1 day')`,
    );
    return { id, executionId };
  }

  it("a pending approval has no decision yet", async () => {
    const { id } = await approval();
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set decided_at = now() where id = ${id}`,
      ),
      "ai_agent_approvals_pending_undecided",
    );
  });

  it("an approval, rejection or use must name the person who decided", async () => {
    const { id } = await approval();
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set status = 'approved' where id = ${id}`,
      ),
      "ai_agent_approvals_decision_attributed",
    );
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set status = 'rejected', decided_at = now() where id = ${id}`,
      ),
      "ai_agent_approvals_decision_attributed",
    );
    await db().execute(
      sql`update ai_agent_approvals set status = 'approved', decided_at = now(), decided_by_user_id = ${adminId} where id = ${id}`,
    );
  });

  it("is consumed exactly when it has a use time, and an outcome only once consumed", async () => {
    const { id } = await approval();
    await db().execute(
      sql`update ai_agent_approvals set status = 'approved', decided_at = now(), decided_by_user_id = ${adminId} where id = ${id}`,
    );
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set status = 'consumed' where id = ${id}`,
      ),
      "ai_agent_approvals_consumed_iff",
    );
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set consumed_at = now() where id = ${id}`,
      ),
      "ai_agent_approvals_consumed_iff",
    );
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set outcome = 'success' where id = ${id}`,
      ),
      "ai_agent_approvals_consumed_iff",
    );
  });

  it("only moves forward: a spent or rejected approval cannot be re-armed, and its target cannot change", async () => {
    const decide = (id: string, to: string) =>
      sql`update ai_agent_approvals set status = ${to}::ai_approval_status, decided_at = now(), decided_by_user_id = ${adminId} where id = ${id}`;
    const spent = await approval();
    await db().execute(decide(spent.id, "approved"));
    await db().execute(
      sql`update ai_agent_approvals set status = 'consumed', consumed_at = now() where id = ${spent.id}`,
    );
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set status = 'approved', consumed_at = null where id = ${spent.id}`,
      ),
      "cannot go from consumed to approved",
    );
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set expires_at = now() + interval '30 days' where id = ${spent.id}`,
      ),
      "keeps its expiry",
    );

    const rejected = await approval();
    await db().execute(decide(rejected.id, "rejected"));
    await expectDbRefusal(
      run(decide(rejected.id, "approved")),
      "cannot go from rejected to approved",
    );

    const other = await approval();
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set execution_id = ${spent.executionId} where id = ${other.id}`,
      ),
      "cannot change",
    );
    await expectDbRefusal(
      run(
        sql`update ai_agent_approvals set action_key = 'price.change_published' where id = ${other.id}`,
      ),
      "cannot change",
    );
  });

  it("allows one open approval per execution and action, and a new one once the first is closed", async () => {
    const { id, executionId } = await approval();
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_approvals (agent_id, execution_id, action_key, description, expires_at) values (${agentId}, ${executionId}, 'refund.issue', 'again', now() + interval '1 day')`,
      ),
      "ai_agent_approvals_one_open_uidx",
    );
    await db().execute(
      sql`update ai_agent_approvals set status = 'cancelled' where id = ${id}`,
    );
    await db().execute(
      sql`insert into ai_agent_approvals (agent_id, execution_id, action_key, description, expires_at) values (${agentId}, ${executionId}, 'refund.issue', 'again', now() + interval '1 day')`,
    );
  });

  it("must expire after it was requested", async () => {
    const executionId = await execution();
    await expectDbRefusal(
      run(
        sql`insert into ai_agent_approvals (agent_id, execution_id, action_key, description, expires_at, requested_at) values (${agentId}, ${executionId}, 'refund.issue', 'd', now() - interval '1 day', now())`,
      ),
      "ai_agent_approvals_expiry_after_request",
    );
  });
});
