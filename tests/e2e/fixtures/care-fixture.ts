/**
 * A stalled journey step for the Student Care end-to-end test (D-0048).
 *
 *   pnpm e2e:care add <applicationReference>   # prints { opened } as JSON
 *   pnpm e2e:care remove <applicationReference>
 *
 * The test creates a real application through the API as a student. This
 * makes it look like a confirmed application whose visa step has been blocked
 * for four days, then runs the same scan the worker runs, so the care task
 * the page shows is the one the agent really opens. `remove` deletes the
 * application (its care tasks and history cascade) and is idempotent.
 */
import { eq } from "drizzle-orm";

import { systemActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { applicationJourneySteps, applications } from "@/server/db/schema";
import { CareTaskService } from "@/server/services/care-task.service";

const DAY = 24 * 60 * 60 * 1000;

async function applicationId(reference: string): Promise<string | null> {
  const [row] = await db()
    .select({ id: applications.id })
    .from(applications)
    .where(eq(applications.reference, reference));
  return row?.id ?? null;
}

async function add(reference: string): Promise<void> {
  const id = await applicationId(reference);
  if (!id) throw new Error(`No application ${reference}.`);
  await db()
    .update(applications)
    .set({ status: "confirmed" })
    .where(eq(applications.id, id));
  const updatedAt = new Date(Date.now() - 4 * DAY);
  await db()
    .insert(applicationJourneySteps)
    .values({
      applicationId: id,
      stage: "visa",
      status: "blocked",
      updatedAt,
    })
    .onConflictDoUpdate({
      target: [
        applicationJourneySteps.applicationId,
        applicationJourneySteps.stage,
      ],
      set: { status: "blocked", updatedAt },
    });
  const result = await new CareTaskService().scan(
    systemActor("e2e-care-fixture"),
    new Date(),
  );
  // eslint-disable-next-line no-console -- a log line for the person running the fixture; the spec does not read it
  console.log(JSON.stringify({ opened: result.opened }));
}

async function remove(reference: string): Promise<void> {
  const id = await applicationId(reference);
  if (id) await db().delete(applications).where(eq(applications.id, id));
}

async function main(): Promise<void> {
  const [action, reference] = process.argv.slice(2);
  if (!reference)
    throw new Error("Usage: pnpm e2e:care add|remove <reference>");
  if (action === "add") await add(reference);
  else if (action === "remove") await remove(reference);
  else throw new Error("Usage: pnpm e2e:care add|remove <reference>");
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
