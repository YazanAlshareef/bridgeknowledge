import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/AuthForm";
import { AuthShell, AuthSwitch } from "@/components/auth/AuthShell";
import { AUTH_COPY } from "@/components/auth/auth-copy";
import { currentActor } from "@/lib/current-actor";
import { adminHosts } from "@/lib/env";
import { currentLocale } from "@/lib/locale-server";
import { safeReturnPath } from "@/lib/safe-return-path";
import { NO_INDEX } from "@/lib/seo";

import { loginContext } from "./login-copy";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: AUTH_COPY[await currentLocale()].signInTitle,
    robots: NO_INDEX,
  };
}

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ next?: string }> };

const safeNext = (next: string | undefined) =>
  safeReturnPath(next, "/dashboard");

export default async function LoginPage({ searchParams }: Props) {
  const actor = await currentActor();
  const next = safeNext((await searchParams).next);
  if (actor.kind === "user") redirect(next);
  const locale = await currentLocale();
  const copy = AUTH_COPY[locale];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <AuthShell
        locale={locale}
        mode="login"
        title={copy.signInTitle}
        lead={loginContext(next, locale)}
        below={
          <AuthSwitch
            prompt={copy.noAccount}
            href={`/register${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`}
            label={copy.createOne}
          />
        }
      >
        <AuthForm
          mode="login"
          redirectTo={next}
          locale={locale}
          showAdminLink={adminHosts().length === 0}
        />
      </AuthShell>
    </main>
  );
}
