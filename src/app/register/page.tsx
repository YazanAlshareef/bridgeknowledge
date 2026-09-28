import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/AuthForm";
import { Container } from "@/components/ui/container";
import { currentActor } from "@/lib/current-actor";
import { safeReturnPath } from "@/lib/safe-return-path";
import { anonymousActor } from "@/server/auth/context";
import { SchoolSearchService } from "@/server/services/school-search.service";

const schoolSearch = new SchoolSearchService();

export const metadata: Metadata = {
  title: "Create an account",
  description:
    "Create a Bridge Knowledge account to save schools and track an application.",
};

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ next?: string }> };

const safeNext = (next: string | undefined) =>
  safeReturnPath(next, "/dashboard");

export default async function RegisterPage({ searchParams }: Props) {
  // Someone already signed in has no use for this page.
  const actor = await currentActor();
  const next = safeNext((await searchParams).next);
  if (actor.kind === "user") redirect(next);

  // A school registrant picks their own listing from this set. D-0018
  // records that self-claim, not verification, is what currently gates it.
  const catalogue = await schoolSearch.search(anonymousActor, {
    sort: "name",
    pageSize: "50",
  });
  const claimableSchools = catalogue.data.map((school) => ({
    id: school.id,
    name: school.name,
    city: school.city.nameEn ?? "",
    country: school.country.nameEn,
  }));

  return (
    <main lang="en" dir="ltr" className="flex flex-1 flex-col">
      <Container className="max-w-lg py-12 sm:py-16">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          Create an account
        </h1>
        <p className="text-ink-muted mt-2 text-base">
          Saving schools and starting an application both need an account.
          Browsing does not.
        </p>

        <div className="border-border-subtle bg-surface-raised rounded-token-lg mt-6 border p-5 sm:p-6">
          <AuthForm
            mode="register"
            redirectTo={next}
            schools={claimableSchools}
          />
        </div>

        <p className="text-ink-muted mt-4 text-sm">
          Already have an account?{" "}
          <Link
            href={`/login${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="text-primary hover:underline"
          >
            Sign in
          </Link>
        </p>

        <p className="text-ink-muted mt-6 text-sm leading-relaxed">
          We collect only what an application needs. Bridge Knowledge is an
          independent platform, not a government authority: it does not grant
          visas or issue government approvals.
        </p>
      </Container>
    </main>
  );
}
