import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { LOCALES, type ProductLocale } from "@/server/domain/locale";
import { validationFailed } from "@/server/errors";

const setLocaleSchema = z.object({ locale: z.enum(LOCALES) }).strict();

export class PreferencesService {
  /**
   * Record a language choice.
   *
   * Anyone may choose a language, signed in or not; the caller sets the
   * cookie. For a signed-in user the choice is also written to
   * `users.preferred_locale`, so it follows the account to another device
   * and, later, to the mobile app.
   */
  async setLocale(actor: Actor, params: unknown): Promise<ProductLocale> {
    const parsed = setLocaleSchema.safeParse(params);
    if (!parsed.success) {
      throw validationFailed("locale must be one of: en, ar.");
    }

    if (actor.kind === "user") {
      await db()
        .update(users)
        .set({ preferredLocale: parsed.data.locale, updatedAt: new Date() })
        .where(eq(users.id, actor.userId));
    }

    return parsed.data.locale;
  }
}
