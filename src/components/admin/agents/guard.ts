import { notFound, redirect } from "next/navigation";

import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import type { AuthenticatedActor } from "@/server/auth/context";
import { AppError } from "@/server/errors";

/**
 * The page-side door. Anonymous visitors are sent to the administrator sign-in and return here;
 * anyone who is not an administrator gets a 404, not a 403: the page's
 * existence is not for them to learn. This is presentation. Every service
 * enforces the same rule on its own, and that is the boundary.
 */
export async function requireAdminPage(
  returnTo: string,
): Promise<{ actor: AuthenticatedActor; locale: Locale }> {
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  if (actor.kind !== "user") {
    // Administrators have their own door (D-0052); the public form would only
    // tell them to come here.
    redirect(`/admin/login?next=${encodeURIComponent(returnTo)}`);
  }
  if (actor.role !== "admin") notFound();
  return { actor, locale };
}

/**
 * Run a loader. A missing record is a real 404; anything else becomes
 * `{ ok: false }` so the page can say the data could not be read, instead of
 * showing nothing, or something stale, as though it were the truth.
 */
export async function loadOrFail<T>(
  load: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await load() };
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") notFound();
    if (error instanceof AppError && error.code === "validation_failed") {
      notFound();
    }
    console.error("[control-room] could not load", error);
    return { ok: false };
  }
}
