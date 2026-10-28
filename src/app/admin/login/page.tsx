import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ADMIN_AUTH_COPY } from "@/components/admin/auth/admin-auth-copy";
import { AdminSignIn } from "@/components/admin/auth/AdminSignIn";
import { AuthShell, AuthSwitch } from "@/components/auth/AuthShell";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { safeReturnPath } from "@/lib/safe-return-path";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: ADMIN_AUTH_COPY[await currentLocale()].metaLogin,
    robots: NO_INDEX,
  };
}

export const dynamic = "force-dynamic";

const HOME = "/admin/claims";

type Props = { searchParams: Promise<{ next?: string; setup?: string }> };

/** Only a page under /admin: this door leads to the admin area and nowhere else. */
function adminNext(next: string | undefined): string {
  const path = safeReturnPath(next, HOME);
  return path === "/admin" || path.startsWith("/admin/") ? path : HOME;
}

/**
 * The administrator's own sign-in (D-0052). Open to anyone, on purpose: it is
 * how an administrator gets a session, and it shows nothing but a form. Every
 * other page under /admin checks for itself with `requireAdminPage`.
 */
export default async function AdminLoginPage({ searchParams }: Props) {
  const [actor, locale, params] = await Promise.all([
    currentActor(),
    currentLocale(),
    searchParams,
  ]);
  const next = adminNext(params.next);
  if (actor.kind === "user" && actor.role === "admin") redirect(next);
  const copy = ADMIN_AUTH_COPY[locale];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <AuthShell
        locale={locale}
        mode="login"
        title={copy.loginTitle}
        lead={copy.loginLead}
        withPanel={false}
        below={<AuthSwitch prompt="" href="/login" label={copy.backToMain} />}
      >
        <AdminSignIn
          locale={locale}
          redirectTo={next}
          initialNotice={params.setup === "1" ? copy.afterEnrol : undefined}
        />
      </AuthShell>
    </main>
  );
}
