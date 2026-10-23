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
  const copy = AUTH_COPY[locale];
  return pageMetadata({
    locale,
    path: "/register",
    title: copy.registerTitle,
    description: copy.registerDescription,
    robots: NO_INDEX,
  });
}

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ next?: string }> };

const safeNext = (next: string | undefined) =>
  safeReturnPath(next, "/dashboard");

export default async function RegisterPage({ searchParams }: Props) {
  // Someone already signed in has no use for this page.
  const actor = await currentActor();
  const next = safeNext((await searchParams).next);
  if (actor.kind === "user") redirect(next);

  const locale = await currentLocale();
  const copy = AUTH_COPY[locale];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <AuthShell
        locale={locale}
        mode="register"
        title={copy.registerTitle}
        lead={copy.registerLead}
        below={
          <>
            <AuthSwitch
              prompt={copy.haveAccount}
              href={localizedHref(
                `/login${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`,
                locale,
              )}
              label={copy.signInLink}
            />
            <p className="text-ink-muted leading-relaxed">{copy.privacy}</p>
          </>
        }
      >
        <AuthForm mode="register" redirectTo={next} locale={locale} />
      </AuthShell>
    </main>
  );
}
