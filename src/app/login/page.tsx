import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/AuthForm";
import { Container } from "@/components/ui/container";
import { currentActor } from "@/lib/current-actor";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your Bridge Knowledge account.",
};

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ next?: string }> };

/** Only an internal path is honoured — never an absolute URL an attacker could supply to redirect a signed-in session off-site. */
function safeNext(next: string | undefined): string {
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return "/dashboard";
}

export default async function LoginPage({ searchParams }: Props) {
  const actor = await currentActor();
  const next = safeNext((await searchParams).next);
  if (actor.kind === "user") redirect(next);

  return (
    <main className="flex flex-1 flex-col">
      <Container className="max-w-md py-12 sm:py-16">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          Sign in
        </h1>

        <div className="border-border-subtle bg-surface-raised rounded-token-lg mt-6 border p-5 sm:p-6">
          <AuthForm mode="login" redirectTo={next} />
        </div>

        <p className="text-ink-muted mt-4 text-sm">
          No account yet?{" "}
          <Link
            href={`/register${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="text-primary hover:underline"
          >
            Create one
          </Link>
        </p>
      </Container>
    </main>
  );
}
