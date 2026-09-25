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

export default async function LoginPage() {
  const actor = await currentActor();
  if (actor.kind === "user") redirect("/dashboard");

  return (
    <main className="flex flex-1 flex-col">
      <Container className="max-w-md py-12 sm:py-16">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          Sign in
        </h1>

        <div className="border-border-subtle bg-surface-raised rounded-token-lg mt-6 border p-5 sm:p-6">
          <AuthForm mode="login" />
        </div>

        <p className="text-ink-muted mt-4 text-sm">
          No account yet?{" "}
          <Link href="/register" className="text-primary hover:underline">
            Create one
          </Link>
        </p>
      </Container>
    </main>
  );
}
