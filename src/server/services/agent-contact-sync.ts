import { and, eq } from "drizzle-orm";

import { aiAgentContacts } from "@/server/db/schema";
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
