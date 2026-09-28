import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { anonymousActor, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { PreferencesService } from "@/server/services/preferences.service";

const preferences = new PreferencesService();
const userId = randomUUID();

const student: Actor = {
  kind: "user",
  userId,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
};

beforeAll(async () => {
  await db()
    .insert(users)
    .values({
      id: userId,
      email: `prefs-${userId}@example.test`,
      role: "student",
      status: "active",
    });
});

afterAll(async () => {
  await db().delete(users).where(eq(users.id, userId));
});

async function storedLocale(): Promise<string> {
  const [row] = await db()
    .select({ locale: users.preferredLocale })
    .from(users)
    .where(eq(users.id, userId));
  return row.locale;
}

describe("PreferencesService.setLocale", () => {
  it("stores a signed-in user's choice on their account", async () => {
    // Stored so the language can follow the account to another device.
    // Reading it back at sign-in is not built yet (docs/TASKS.md); today the
    // cookie alone decides the language.
    await expect(
      preferences.setLocale(student, { locale: "ar" }),
    ).resolves.toBe("ar");
    expect(await storedLocale()).toBe("ar");

    await preferences.setLocale(student, { locale: "en" });
    expect(await storedLocale()).toBe("en");
  });

  it("accepts an anonymous visitor without touching any account", async () => {
    await expect(
      preferences.setLocale(anonymousActor, { locale: "ar" }),
    ).resolves.toBe("ar");
  });

  it("refuses a locale the product does not ship", async () => {
    for (const locale of ["fr", "AR", "", "en-US"]) {
      await expect(
        preferences.setLocale(student, { locale }),
        `locale ${JSON.stringify(locale)}`,
      ).rejects.toThrow(AppError);
    }
  });

  it("refuses unknown fields rather than ignoring them", async () => {
    await expect(
      preferences.setLocale(student, { locale: "ar", role: "admin" }),
    ).rejects.toThrow(AppError);
  });
});
