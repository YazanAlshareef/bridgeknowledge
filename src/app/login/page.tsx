import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/AuthForm";
import { AuthShell, AuthSwitch } from "@/components/auth/AuthShell";
import { AUTH_COPY } from "@/components/auth/auth-copy";
import { pageMetadata } from "@/components/seo/page-metadata";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { localizedHref } from "@/lib/locale-path";
import { safeReturnPath } from "@/lib/safe-return-path";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  return pageMetadata({
    locale,
    path: "/login",
    title: AUTH_COPY[locale].signInTitle,
    description: AUTH_COPY[locale].signInDescription,
    robots: NO_INDEX,
  });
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
        below={
          <AuthSwitch
            prompt={copy.noAccount}
            href={localizedHref(
              `/register${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`,
              locale,
            )}
            label={copy.createOne}
          />
        }
      >
        <AuthForm mode="login" redirectTo={next} locale={locale} />
      </AuthShell>
    </main>
  );
}
