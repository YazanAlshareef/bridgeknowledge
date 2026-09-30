import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/AuthForm";
import { Container } from "@/components/ui/container";
import { AUTH_COPY } from "@/components/auth/auth-copy";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { safeReturnPath } from "@/lib/safe-return-path";

export async function generateMetadata(): Promise<Metadata> {
  return { title: AUTH_COPY[await currentLocale()].signInTitle };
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
      <Container className="max-w-md py-12 sm:py-16">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          {copy.signInTitle}
        </h1>

        <div className="border-border-subtle bg-surface-raised rounded-token-lg mt-6 border p-5 sm:p-6">
          <AuthForm mode="login" redirectTo={next} locale={locale} />
        </div>

        <p className="text-ink-muted mt-4 text-sm">
          {copy.noAccount}{" "}
          <Link
            href={`/register${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="text-primary hover:underline"
          >
            {copy.createOne}
          </Link>
        </p>
      </Container>
    </main>
  );
}
