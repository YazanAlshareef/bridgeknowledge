import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applications,
  courses,
  guardianships,
  schoolMemberships,
  studentProfiles,
  users,
} from "@/server/db/schema";
import { testOutbox } from "@/server/email/transport";
import { clearAttemptsWithPrefix } from "@/server/security/rate-limit";
import { ApplicationService } from "@/server/services/application.service";
import { NotificationService } from "@/server/services/notification.service";

/**
 * Who is emailed about an application (D-0071): the people who may read it,
 * with a confirmed address, except whoever made the change. The negative
 * cases matter most: an email is a copy of the fact that something happened,
 * sent to an inbox the platform cannot take back.
 */

const applicationService = new ApplicationService();
const notifications = new NotificationService();

const ids = {
  student: randomUUID(),
  guardian: randomUUID(),
  pendingGuardian: randomUUID(),
  unverifiedGuardian: randomUUID(),
  staff: randomUUID(),
  pendingStaff: randomUUID(),
  stranger: randomUUID(),
};
const emails = Object.fromEntries(
  Object.entries(ids).map(([name, id]) => [
    name,
    `notice-${name}-${id}@example.test`,
  ]),
) as Record<keyof typeof ids, string>;

let applicationId: string;
let schoolId: string;

const student: Actor = {
  kind: "user",
  userId: ids.student,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
};

const recipients = () =>
  testOutbox
    .messages()
    .map((m) => m.to)
    .sort();

beforeAll(async () => {
  const [course] = await db()
    .select({ id: courses.id, schoolId: courses.schoolId })
    .from(courses)
    .where(eq(courses.status, "published"))
    .limit(1);
  schoolId = course.schoolId;

  const verified = new Date();
  await db()
    .insert(users)
    .values(
      (Object.keys(ids) as (keyof typeof ids)[]).map((name) => ({
        id: ids[name],
        email: emails[name],
        role: name.includes("uardian")
          ? ("parent" as const)
          : name.includes("taff")
            ? ("school" as const)
            : ("student" as const),
        status: "active" as const,
        emailVerifiedAt: name === "unverifiedGuardian" ? null : verified,
      })),
    );
  await db()
    .insert(studentProfiles)
    .values({ userId: ids.student, firstName: "Noor", lastName: "Notice" });
  await db()
    .insert(guardianships)
    .values([
      {
        guardianUserId: ids.guardian,
        studentUserId: ids.student,
        status: "active",
      },
      {
        guardianUserId: ids.pendingGuardian,
        studentUserId: ids.student,
        status: "pending",
      },
      {
        guardianUserId: ids.unverifiedGuardian,
        studentUserId: ids.student,
        status: "active",
      },
    ]);
  await db()
    .insert(schoolMemberships)
    .values([
      { schoolId, userId: ids.staff, status: "active" },
      { schoolId, userId: ids.pendingStaff, status: "pending" },
    ]);

  applicationId = (
    await applicationService.create(student, {
      courseId: course.id,
      durationWeeks: 4,
    })
  ).id;
});

beforeEach(async () => {
  testOutbox.clear();
  await clearAttemptsWithPrefix("notice:");
});

afterAll(async () => {
  testOutbox.clear();
  await db()
    .delete(applications)
    .where(eq(applications.studentUserId, ids.student));
  await db()
    .delete(users)
    .where(inArray(users.id, Object.values(ids)));
});

/** Only the people this file made: the seeded school may have other members. */
const ours = (list: string[]) =>
  list.filter((to) => Object.values(emails).includes(to));

describe("NotificationService", () => {
  it("does not tell the school about a draft", async () => {
    await notifications.applicationStatusChanged(applicationId, ids.student);
    // The student made the change; the active, verified guardian is told; the
    // school cannot see a draft, so its staff are not.
    expect(ours(recipients())).toEqual([emails.guardian]);
  });

  it("tells active, verified readers about a status change, never its author", async () => {
    await applicationService.transition(student, applicationId, "submitted");
    testOutbox.clear();
    await notifications.applicationStatusChanged(applicationId, ids.student);

    expect(ours(recipients())).toEqual([emails.guardian, emails.staff].sort());
    const mail = testOutbox.messages().find((m) => m.to === emails.staff)!;
    expect(mail.kind).toBe("application_updated");
    expect(mail.text).toContain(`/applications/${applicationId}`);
    // Nothing about the application itself is in the email.
    expect(mail.text).not.toContain("Noor");
    expect(mail.text).not.toContain("submitted");
  });

  it("sends one new-message email per person per window, not one per message", async () => {
    await notifications.newMessage(applicationId, ids.staff);
    expect(ours(recipients())).toEqual(
      [emails.guardian, emails.student].sort(),
    );
    testOutbox.clear();
    await notifications.newMessage(applicationId, ids.staff);
    expect(ours(recipients())).toEqual([]);
  });

  it("stops telling a parent whose link was revoked", async () => {
    await db()
      .update(guardianships)
      .set({ status: "revoked" })
      .where(eq(guardianships.guardianUserId, ids.guardian));
    await notifications.applicationStatusChanged(applicationId, ids.staff);
    expect(ours(recipients())).toEqual([emails.student]);
  });

  it("never throws for an application that does not exist", async () => {
    await expect(
      notifications.applicationStatusChanged(randomUUID(), ids.student),
    ).resolves.toBe(0);
  });
});
