import { and, eq, inArray } from "drizzle-orm";

import { aiAgentApprovals, aiAgentContacts } from "@/server/db/schema";
import { recordEvent, type DbLike } from "@/server/services/ai-agent-shared";

/**
 * Keeps a contact in step with the approval it waits on (D-0051).
 *
 * Called from the two places an approval can end its wait: a person's decision
 * and an execution ending. An approved approval makes the contact `approved`;
 * a rejected or cancelled one makes it `cancelled`. Nothing here sends anything.
 */
export async function settleContactsForApproval(
  executor: DbLike,
  approvalId: string,
  outcome: "approved" | "rejected" | "cancelled",
): Promise<void> {
  const next = outcome === "approved" ? "approved" : "cancelled";
  const moved = await executor
    .update(aiAgentContacts)
    .set({ status: next })
    .where(
      and(
        eq(aiAgentContacts.approvalId, approvalId),
        eq(aiAgentContacts.status, "awaiting_approval"),
      ),
    )
    .returning({
      id: aiAgentContacts.id,
      agentId: aiAgentContacts.agentId,
      taskId: aiAgentContacts.taskId,
      executionId: aiAgentContacts.executionId,
    });
  for (const contact of moved) {
    await recordEvent(executor, {
      agentId: contact.agentId,
      executionId: contact.executionId,
      orgTaskId: contact.taskId,
      type: "org.contact_status",
      summary:
        next === "approved"
          ? "Contact approved. It has not been sent."
          : "Contact cancelled: its approval was not granted.",
      data: { contactId: contact.id, status: next, approvalId },
    });
  }
}

/** A contact that will not be sent leaves no live approval behind. */
export async function cancelContactApproval(
  executor: DbLike,
  approvalId: string | null,
  note: string,
): Promise<void> {
  if (!approvalId) return;
  await executor
    .update(aiAgentApprovals)
    .set({ status: "cancelled", decisionNote: note })
    .where(
      and(
        eq(aiAgentApprovals.id, approvalId),
        inArray(aiAgentApprovals.status, ["pending", "approved"]),
      ),
    );
}

/**
 * Withdraw one contact that has not been sent: its approval (if any) is
 * cancelled, the contact becomes `cancelled`, and the event says so. The ONE
 * path for `cancelContact` and for a task that ends, so a withdrawn message and
 * a message whose task ended cannot differ. The caller holds the contact's lock.
 */
export async function withdrawContact(
  executor: DbLike,
  contact: {
    id: string;
    agentId: string;
    taskId: string;
    executionId: string | null;
    approvalId: string | null;
  },
  actorUserId: string | null,
  why = "Withdrawn. Not sent.",
): Promise<void> {
  await cancelContactApproval(
    executor,
    contact.approvalId,
    "Message withdrawn.",
  );
  await executor
    .update(aiAgentContacts)
    .set({ status: "cancelled" })
    .where(eq(aiAgentContacts.id, contact.id));
  await recordEvent(executor, {
    agentId: contact.agentId,
    executionId: contact.executionId,
    orgTaskId: contact.taskId,
    actorUserId,
    type: "org.contact_status",
    summary: why,
    data: { contactId: contact.id, status: "cancelled" },
  });
}

/** A task ended: withdraw every contact of these tasks that was not yet sent. */
export async function withdrawOpenContactsForTasks(
  executor: DbLike,
  taskIds: string[],
  actorUserId: string | null,
  why: string,
): Promise<number> {
  if (taskIds.length === 0) return 0;
  const open = await executor
    .select()
    .from(aiAgentContacts)
    .where(
      and(
        inArray(aiAgentContacts.taskId, taskIds),
        inArray(aiAgentContacts.status, [
          "drafted",
          "awaiting_approval",
          "approved",
        ]),
      ),
    )
    .for("update");
  for (const contact of open) {
    await withdrawContact(executor, contact, actorUserId, why);
  }
  return open.length;
}
